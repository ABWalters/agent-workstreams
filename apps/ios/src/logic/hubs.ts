// The hubs this device has connected to, the latest first.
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
