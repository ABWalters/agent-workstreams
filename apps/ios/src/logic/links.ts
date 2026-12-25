// Every way the app is told where to go, and every URL the web view wants to load. Pure, so it is
// tested without a device.
import { isThreadId } from "@threadwrangler/contract"

// The hub address as typed: https only (the microphone and iOS both want it), origin only.
export function parseHubAddress(input: string): string | null {
  const typed = input.trim()
  if (!typed) return null
  const url = toUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`)
  if (url?.protocol !== "https:" || url.username || url.password) return null
  if (url.pathname !== "/" || url.search || url.hash) return null
  return url.origin
}

export function toUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

export type ThreadLink = { id: string; server?: string }

const SERVER_ID = /^[A-Za-z0-9_-]{4,64}$/

// threadwrangler://thread/<id> or thread/<server id>/<id>, and nothing else.
export function threadFromLink(link: string): ThreadLink | null {
  const found = /^threadwrangler:\/\/thread\/(?:([^/?#]+)\/)?([^/?#]+)\/?$/.exec(link)
  const [, server, id] = found ?? []
  if (!id || !isThreadId(id)) return null
  if (server === undefined) return { id }
  return SERVER_ID.test(server) ? { id, server } : null
}

export type Pushed = { ref: string; server?: string }

// What a tapped push names: a reference its server turns into a thread, and which server sent it.
// A summary or a test names no thread and opens Home.
export function pushed(data: unknown): Pushed | "home" | null {
  const { ref, server } = (data ?? {}) as { ref?: unknown; server?: unknown }
  if (ref === "home") return "home"
  if (typeof ref !== "string" || !/^[a-f0-9]{24}$/.test(ref)) return null
  return typeof server === "string" && SERVER_ID.test(server) ? { ref, server } : { ref }
}

// The thread a server's /p/<ref> address led to.
export function threadOfUrl(url: string): string | null {
  const found = toUrl(url)?.pathname.match(/^\/thread\/([^/]+)$/)?.[1]
  return found && isThreadId(found) ? found : null
}

export type Decision = "allow" | "external" | "deny"

// A page the hub serves to people: its own origin, but not an asset or API answer, which may hold
// agent-written HTML.
export function isHubPage(value: string, origin: string): boolean {
  const url = toUrl(value)
  return url !== null && url.origin === origin && !/^\/api(\/|$)/i.test(url.pathname)
}

const OPENABLE = new Set(["http:", "https:", "mailto:"])

// The navigation allow-list. A frame may only load the hub, and never opens anything outside the
// app: an agent-written frame must not be able to launch the browser.
export function decide(value: string, mainFrame: boolean, origin: string): Decision {
  if (value === "about:blank" || value === "about:srcdoc") return "allow"
  const url = toUrl(value)
  if (!url) return "deny"
  if (!mainFrame) return url.origin === origin ? "allow" : "deny"
  if (isHubPage(value, origin)) return "allow"
  return OPENABLE.has(url.protocol) ? "external" : "deny"
}

// A window the page asked for (target=_blank). Only links a person can follow leave the app.
export function canOpenOutside(value: string): boolean {
  const url = toUrl(value)
  return url !== null && OPENABLE.has(url.protocol)
}
