// Wires the store, the hub and the OpenCode waker. Tests build the same graph over a temp root.
import { homedir } from "node:os"
import { join } from "node:path"
import { STALE_MINUTES } from "@status-hub/rules"
import { allowedHosts, parseHostList } from "../http/security.ts"
import { Hub, type HubOptions } from "../hub/hub.ts"
import { openCodeRoots, openCodeSessionInfo } from "../hub/owner.ts"
import { openCodeProbe, type SessionProbe } from "../hub/sessions.ts"
import { openCodeWaker, type Waker } from "../hub/wake.ts"
import { Store } from "../store/store.ts"

export type Config = {
  root: string
  host: string
  port: number
  viewerDir: string
  holdMs: number
  leaseMs: number
  // Minutes without an agent write before a workstream is stale (Nudge shows).
  staleMinutes: number
  // Wake the owning session directly when no agent is subscribed to a batch's answers.
  wakeFallback: boolean
  // Host names the hub answers to (loopback, the bound host, STATUS_HUB_ALLOWED_HOSTS).
  allowed: Set<string>
  // The address people open pages at. Tool results use it to link a page.
  publicUrl: string
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const host = env.STATUS_HUB_HOST ?? "127.0.0.1"
  const port = Number(env.STATUS_HUB_PORT ?? 8780)
  const wildcard = host === "0.0.0.0" || host === "::" || host === "[::]"
  const shown = wildcard ? "localhost" : host.includes(":") ? `[${host}]` : host
  return {
    root:
      env.STATUS_HUB_ROOT ??
      join(env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"), "status-hub"),
    host,
    port,
    viewerDir: env.STATUS_HUB_VIEWER ?? join(import.meta.dir, "../../dist/viewer"),
    holdMs: Number(env.STATUS_HUB_HOLD_MS ?? 5000),
    leaseMs: Number(env.STATUS_HUB_LEASE_MS ?? 15 * 60 * 1000),
    staleMinutes: Number(env.STATUS_HUB_STALE_MINUTES ?? STALE_MINUTES),
    wakeFallback: !["0", "false", "off"].includes(
      (env.STATUS_HUB_WAKE_FALLBACK ?? "1").toLowerCase(),
    ),
    allowed: allowedHosts(host, parseHostList(env.STATUS_HUB_ALLOWED_HOSTS)),
    publicUrl: (env.STATUS_HUB_PUBLIC_URL ?? `http://${shown}:${port}`).replace(/\/+$/, ""),
  }
}

export function createHub(
  root: string,
  options: {
    wake?: Waker
    holdMs?: number
    graceMs?: number
    leaseMs?: number
    staleMinutes?: number
    nudgeCooldownMinutes?: number
    wakeFallback?: boolean
    probe?: SessionProbe
    chosen?: HubOptions["chosen"]
  } = {},
): Hub {
  return new Hub(new Store(root), options.wake ?? openCodeWaker(), {
    holdMs: options.holdMs,
    graceMs: options.graceMs,
    leaseMs: options.leaseMs,
    staleMinutes: options.staleMinutes,
    nudgeCooldownMinutes: options.nudgeCooldownMinutes,
    wakeFallback: options.wakeFallback,
    chosen: options.chosen,
    roots: openCodeRoots(),
    sessionInfo: openCodeSessionInfo(),
    probe: options.probe ?? openCodeProbe(),
  })
}
