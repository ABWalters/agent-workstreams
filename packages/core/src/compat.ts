// A client may be newer than its hub. What an older hub leaves out is filled in here, and the
// features it lacks are named, so a view offers only what will work.
import type { HomeEntry, HomeResponse, ReadCounts } from "@status-hub/contract"

export type Features = {
  // Snooze and Archive (the hub lists shelved workstreams apart).
  shelf: boolean
  // What changed since you last read, and marking it read.
  reads: boolean
}

export type HomeReading = HomeResponse & { features: Features }

const NO_CHANGES: ReadCounts = { opened: true, fresh: 0, updated: 0 }

export function readHome(data: HomeResponse): HomeReading {
  const all: Partial<HomeEntry>[] = [...data.home, ...(data.away ?? [])]
  const reads = all.every((e) => e.changes !== undefined)
  const filled = (list: HomeEntry[]) =>
    list.map((e) => (e.changes ? e : { ...e, changes: NO_CHANGES }))
  return {
    ...data,
    home: filled(data.home),
    away: filled(data.away ?? []),
    features: { shelf: data.away !== undefined, reads },
  }
}
