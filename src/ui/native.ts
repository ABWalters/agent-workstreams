// The viewer's side of the native shell. Every call works in a plain browser too: it checks the
// shell's capabilities and falls back. The shell injects `window.threadwranglerNative` after a page
// loads and raises READY_EVENT, so anything that depends on it waits with `onNative`.
import {
  type BridgeReply,
  CAPABILITY_OF,
  type Capability,
  COMMAND_EVENT,
  type Haptic,
  type PageCommand,
  parseCommand,
  parseReply,
  READY_EVENT,
  REPLY_EVENT,
  type RequestType,
  reply,
} from "@threadwrangler/contract"
import { registerPushToken } from "./api.ts"

// The app sets this before the page loads: it draws the loader over the page itself.
export const shellDrawsLoader = () =>
  !!(window as { threadwranglerShellLoader?: boolean }).threadwranglerShellLoader

export type NativeHost = { capabilities: readonly string[]; send: (message: unknown) => void }

declare global {
  interface Window {
    threadwranglerNative?: NativeHost
  }
}

export const can = (capability: Capability) =>
  window.threadwranglerNative?.capabilities.includes(capability) ?? false

// Calls `run` once a shell is there; never in a browser.
export function onNative(run: () => void): void {
  if (window.threadwranglerNative) {
    run()
    return
  }
  window.addEventListener(READY_EVENT, () => run(), { once: true })
}

let counter = 0

// The permission prompt can be open for a while, so there is no short timeout.
export function request(
  type: RequestType,
  payload: Record<string, unknown> = {},
  timeoutMs = 120_000,
): Promise<BridgeReply> {
  const id = `web-${Date.now().toString(36)}-${counter++}`
  const host = window.threadwranglerNative
  if (!host || !can(CAPABILITY_OF[type])) return Promise.resolve(reply(id, "unsupported"))
  // The timeout can fire after the page is gone, so it keeps the window it listens on.
  const page = window
  return new Promise((resolve) => {
    const done = (answer: BridgeReply) => {
      clearTimeout(timer)
      page.removeEventListener(REPLY_EVENT, listen)
      resolve(answer)
    }
    const listen = (event: Event) => {
      const answer = parseReply((event as CustomEvent).detail)
      if (answer?.id === id) done(answer)
    }
    const timer = setTimeout(() => done(reply(id, "error", { message: "no answer" })), timeoutMs)
    page.addEventListener(REPLY_EVENT, listen)
    host.send({ v: 1, id, type, payload })
  })
}

export function haptic(kind: Haptic): void {
  if (can("haptics")) void request("haptics.play", { kind }, 2000)
  else navigator.vibrate?.(10)
}

export function registerPush(): void {
  onNative(async () => {
    const answer = await request("push.register")
    if (answer.type === "ok" && answer.payload.token) {
      await registerPushToken(answer.payload.token).catch(() => {})
    }
  })
}

// Tells the shell something about the page. Fire and forget.
export function tell(type: RequestType, payload: Record<string, unknown> = {}): void {
  void request(type, payload, 2000)
}

// The shell's commands. Returns the stop.
export function onCommand(run: (command: PageCommand) => void): () => void {
  const listen = (event: Event) => {
    const command = parseCommand((event as CustomEvent).detail)
    if (command) run(command)
  }
  window.addEventListener(COMMAND_EVENT, listen)
  return () => window.removeEventListener(COMMAND_EVENT, listen)
}
