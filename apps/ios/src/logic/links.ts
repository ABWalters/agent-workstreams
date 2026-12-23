// Every way the app is told where to go, and every URL the web view wants to load. Pure, so it is
// tested without a device.
import { isWorkstreamId } from "../../../../packages/contract/src/ids.ts"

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

// workstreams://w/<id> and nothing else.
export function workstreamFromLink(link: string): string | null {
  const id = /^workstreams:\/\/w\/([^/?#]+)\/?$/.exec(link)?.[1]
  return id && isWorkstreamId(id) ? id : null
}

// The reference a tapped push carries; the hub turns it into a workstream page. A summary or a test
// names none and opens Home.
export function pushPath(data: unknown): string | null {
  const ref = (data as { ref?: unknown } | null | undefined)?.ref
  if (ref === "home") return "/"
  return typeof ref === "string" && /^[a-f0-9]{24}$/.test(ref) ? `/p/${ref}` : null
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
