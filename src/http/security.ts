// Who may reach the hub, and what the browser may run. There is no sign-in: the guard works on the
// request's Host and Origin, and on the content type of a write.
//
// - Host: must be a name the hub answers to (loopback, the bound address, THREADWRANGLER_ALLOWED_HOSTS).
//   Stops DNS rebinding, where another site's name is pointed at the hub's address.
// - Origin: when a browser sends one, it must be one of those names too. A page on another site
//   cannot read or write the hub. Clients that send no Origin (MCP clients, curl) pass.
// - Writes (POST, PUT, PATCH, DELETE under /api; POST to /mcp) must send application/json. A plain
//   HTML form cannot send that, and a cross-site fetch would need a preflight the hub never allows.
import type { IncomingMessage } from "node:http"

const LOOPBACK = ["localhost", "127.0.0.1", "::1"]
const WILDCARD = new Set(["0.0.0.0", "::", "[::]"])

// The names the hub answers to: loopback, the bound address unless it is a wildcard, and any extra
// names (for example a private network name) from THREADWRANGLER_ALLOWED_HOSTS.
export function allowedHosts(bindHost: string, extra: string[] = []): Set<string> {
  const names = [...LOOPBACK, ...(WILDCARD.has(bindHost) ? [] : [bindHost]), ...extra]
  return new Set(names.map(normalize).filter((name) => name !== ""))
}

// Reads THREADWRANGLER_ALLOWED_HOSTS: a comma-separated list of host names.
export function parseHostList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "")
}

// The bare host name of a Host or Origin value: no port, no brackets, lower case.
export function hostName(hostPort: string): string {
  const value = hostPort.trim()
  if (value.startsWith("[")) return normalize(value.slice(1, value.indexOf("]")))
  const colons = value.split(":").length - 1
  return normalize(colons === 1 ? value.slice(0, value.indexOf(":")) : value)
}

function normalize(name: string): string {
  return name
    .trim()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase()
}

export type Refusal = { status: 403 | 415; error: string }

// Why a request must not be served, or null when it may be.
export function refuse(
  req: IncomingMessage,
  allowed: ReadonlySet<string>,
  write: boolean,
): Refusal | null {
  const host = req.headers.host
  if (!host || !allowed.has(hostName(host))) {
    return {
      status: 403,
      error: `host "${host ?? ""}" is not allowed; add it to THREADWRANGLER_ALLOWED_HOSTS`,
    }
  }
  const origin = req.headers.origin
  if (origin !== undefined && !originAllowed(origin, allowed)) {
    return { status: 403, error: "this page's origin is not allowed to use the server" }
  }
  if (write && !isJson(req.headers["content-type"])) {
    return { status: 415, error: "send the request with Content-Type: application/json" }
  }
  return null
}

function originAllowed(origin: string, allowed: ReadonlySet<string>): boolean {
  try {
    const url = new URL(origin)
    return (
      (url.protocol === "http:" || url.protocol === "https:") && allowed.has(hostName(url.host))
    )
  } catch {
    return false
  }
}

function isJson(contentType: string | undefined): boolean {
  return (contentType ?? "").split(";")[0]?.trim().toLowerCase() === "application/json"
}

// The viewer: its own scripts and styles only, no network except the hub itself, no plugins and no
// framing of other pages. Scripts are files from the same origin, so no inline script can run.
// Inline styles stay allowed: Solid and the diagram SVG set them.
export const VIEWER_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ")

// A picture or SVG served on its own: it runs nothing, loads nothing, and is an opaque origin.
export const ASSET_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox"

// An <Html> page runs under a strict CSP: no network, no fetch to the hub, scripts and styles only
// from the page itself. `sandbox allow-scripts` keeps it an opaque origin even if opened directly.
export const HTML_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; sandbox allow-scripts"

// Names and addresses that only a private network answers to: loopback, private and tailnet
// ranges, and names no public DNS serves.
export function isPrivateName(name: string): boolean {
  const host = normalize(name).replace(/^::ffff:/, "")
  if (host.includes(":")) return host === "::1" || /^(f[cd]|fe[89ab])[0-9a-f]{0,2}:/.test(host)
  const v4 = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    if (a === 127 || a === 10 || (a === 192 && b === 168) || (a === 169 && b === 254)) return true
    return (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127)
  }
  if (host === "") return false
  return !host.includes(".") || /\.(ts\.net|local|lan|internal|home\.arpa|localhost)$/.test(host)
}

// Whether a request came in over a private network: by the name it asked for and the address it
// came from. A Tailscale Funnel request is public, whatever its name.
export function privateRequest(req: IncomingMessage): boolean {
  const from = req.socket.remoteAddress
  return (
    isPrivateName(hostName(req.headers.host ?? "")) &&
    (from === undefined || isPrivateName(from)) &&
    req.headers["tailscale-funnel-request"] === undefined
  )
}
