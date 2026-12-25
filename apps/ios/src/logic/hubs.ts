// The hubs this device has connected to, the latest first, and what the screens call them.
export type SavedHub = { origin: string; hosted: boolean }

const KEPT = 5

export function parseHubs(text: string | null): SavedHub[] {
  try {
    const value: unknown = JSON.parse(text ?? "[]")
    if (!Array.isArray(value)) return []
    return value.filter(
      (h): h is SavedHub => typeof h?.origin === "string" && typeof h.hosted === "boolean",
    )
  } catch {
    return []
  }
}

export const remember = (hubs: SavedHub[], hub: SavedHub): SavedHub[] =>
  [hub, ...hubs.filter((h) => h.origin !== hub.origin)].slice(0, KEPT)

// The official hub goes by name; your own show their address.
export const hubName = (origin: string, official: string | null) =>
  origin === official ? "Official server" : origin.replace(/^https:\/\//, "")

// The official hub first, whether or not it has been used.
export const listed = (hubs: SavedHub[], official: string | null): SavedHub[] =>
  official
    ? [{ origin: official, hosted: true }, ...hubs.filter((h) => h.origin !== official)]
    : hubs

export function hubNote(hub: SavedHub, official: string | null, signedIn: boolean): string {
  const own = hub.origin === official ? "" : "Your own, "
  const state = !hub.hosted ? "no sign-in" : signedIn ? "signed in" : "not signed in"
  const note = own + state
  return note.charAt(0).toUpperCase() + note.slice(1)
}

// A sign-in ends at most this long after it was made (the hub's refreshAbsolute).
const LASTS_MS = 90 * 86_400_000

export const lastDay = (since: number) =>
  new Date(since + LASTS_MS).toLocaleDateString("en-GB", { day: "numeric", month: "long" })
