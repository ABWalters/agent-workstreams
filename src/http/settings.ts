// The Settings routes. The guard in security.ts has already run; changing the key also needs a
// request from a private network, because the hub has no sign-in.
import type { IncomingMessage } from "node:http"
import type { SettingsResponse } from "@threadwrangler/contract"
import { HubError } from "@threadwrangler/rules"
import type { Push } from "../push/push.ts"
import type { SettingsStore } from "../settings/store.ts"
import type { VoiceKey } from "../settings/voice-key.ts"
import { privateRequest } from "./security.ts"

export type SettingsService = { store: SettingsStore; key: VoiceKey; defaultModel: string }

// Key changes and tests together, so a stranger cannot use the hub to try keys.
const KEY_CALLS = 10
const KEY_WINDOW_MS = 60_000

export function settingsRoutes(
  { store, key, defaultModel }: SettingsService,
  push: Push | undefined,
  now: () => number = Date.now,
) {
  let calls: number[] = []
  const view = (): SettingsResponse => ({
    settings: store.get(),
    voiceKey: key.state(),
    defaultModel,
    devices: push?.tokens.list().length ?? 0,
    held: push?.heldCount() ?? 0,
  })
  const guardKey = (req: IncomingMessage) => {
    if (!privateRequest(req)) {
      throw new HubError("The key can only be changed over a private network.", 403)
    }
    calls = calls.filter((at) => now() - at < KEY_WINDOW_MS)
    if (calls.length >= KEY_CALLS) throw new HubError("Too many tries; wait a minute.", 429)
    calls.push(now())
  }
  // Answers with a status and a body, or null when the path is not one of these.
  return async (
    req: IncomingMessage,
    path: string,
    body: () => Promise<Record<string, unknown>>,
  ): Promise<{ status: number; body: unknown } | null> => {
    const method = req.method ?? "GET"
    const ok = () => ({ status: 200, body: view() })
    const wrong = (use: string) => ({ status: 405, body: { error: `use ${use}` } })
    if (path === "/api/settings") {
      if (method === "GET") return ok()
      if (method !== "PATCH") return wrong("GET or PATCH")
      store.patch(await body())
      return ok()
    }
    if (path === "/api/settings/voice-key") {
      if (method !== "PUT" && method !== "DELETE") return wrong("PUT or DELETE")
      guardKey(req)
      if (method === "PUT") await key.save((await body()).key)
      else key.remove()
      return ok()
    }
    if (path === "/api/settings/voice-key/test") {
      if (method !== "POST") return wrong("POST")
      guardKey(req)
      await key.test()
      return ok()
    }
    if (path === "/api/push/test" && push) {
      if (method !== "POST") return wrong("POST")
      await push.test((await body()).token)
      return { status: 200, body: {} }
    }
    return null
  }
}
