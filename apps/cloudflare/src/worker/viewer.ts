// The shared viewer, built by Vite into Worker assets. Its files are this repo's public code; a
// page of it is served only to the owner, under the same policy as the local hub's.
const CSP = [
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
  "frame-ancestors 'none'",
].join("; ")

export const isPage = (path: string) => path === "/" || /^\/thread\/[a-z0-9-]{1,48}$/.test(path)

export const isFile = (path: string) =>
  path.startsWith("/assets/") ||
  path.startsWith("/icons/") ||
  ["/manifest.webmanifest", "/sw.js", "/offline.html"].includes(path)

export async function viewerPage(assets: Fetcher, origin: string): Promise<Response> {
  const built = await assets.fetch(new URL("/index.html", origin))
  const headers = new Headers(built.headers)
  headers.set("content-security-policy", CSP)
  headers.set("cache-control", "no-store")
  headers.set("referrer-policy", "no-referrer")
  headers.set("x-content-type-options", "nosniff")
  return new Response(built.body, { status: built.status, headers })
}
