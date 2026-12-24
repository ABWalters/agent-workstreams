// The side panel (/panel?to=<session>): Home and the pages for one session, in a narrow frame.
// Every link inside it stays inside it, so it asks here for addresses.

// The session this address shows, or null outside the panel.
export function panelSession(): string | null {
  if (!/^\/panel(\/|$)/.test(location.pathname)) return null
  return new URLSearchParams(location.search).get("to") ?? ""
}

const to = (session: string) => `to=${encodeURIComponent(session)}`

// Whether the address is Home's, in the viewer or the panel.
export const onHome = () => location.pathname === "/" || location.pathname === "/panel"

export function homeHref(): string {
  const session = panelSession()
  return session === null ? "/" : `/panel?${to(session)}`
}

export function pageHref(id: string, query = ""): string {
  const session = panelSession()
  const path = `/thread/${encodeURIComponent(id)}`
  if (session === null) return query ? `${path}?${query}` : path
  return `/panel${path}?${to(session)}${query ? `&${query}` : ""}`
}
