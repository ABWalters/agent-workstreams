// The Activity card's rows. One row per workstream: its latest agent note (or the finish), with what
// changed on the page since the user last read it. "Unread" is the hub's read record (hub/reads.ts),
// so the page's change marks, the Home list and this card agree on every device.
import { displayStatus, type HomeEntry } from "@status-hub/contract"
import type { TransportPort } from "./transport.ts"

export type ActivityTone = "attention" | "done" | "neutral"

export type ActivityRow = {
  id: string
  title: string
  text: string
  // "2 new · 1 updated", when the page changed since it was last read.
  changes: string
  at: string
  tone: ActivityTone
  unread: boolean
  href: string
  // "nudge": the user's own nudge. It is never unread and has no page changes.
  kind: "update" | "nudge"
}

// A nudge stays in the card this long.
export const NUDGE_WINDOW_MS = 12 * 60 * 60_000

const NUDGE_RESULT = {
  delivered: "delivered",
  no_listener: "no agent listening",
  failed: "failed",
} as const

// How many rows the card shows. The unread count and Mark all seen cover every row.
export const ACTIVITY_LIMIT = 8

export function activityRows(entries: HomeEntry[], now: number = Date.now()): ActivityRow[] {
  const updates = entries
    .map((entry): ActivityRow => {
      const ws = entry.workstream
      const { fresh, updated: changed } = entry.changes
      const kind = displayStatus(ws.state, entry.turn).kind
      const finished = ws.state === "finished"
      const text = finished
        ? ws.summary
          ? `Finished. ${ws.summary}`
          : "Finished."
        : (entry.latestNote?.text ?? ws.summary ?? "")
      return {
        id: ws.id,
        title: ws.title,
        text,
        changes: [fresh > 0 ? `${fresh} new` : "", changed > 0 ? `${changed} updated` : ""]
          .filter(Boolean)
          .join(" · "),
        at: ws.updatedAt,
        tone: finished ? "done" : kind === "needs" || kind === "blocked" ? "attention" : "neutral",
        unread: fresh + changed > 0,
        href: `/w/${encodeURIComponent(ws.id)}`,
        kind: "update",
      }
    })
    .filter((row) => row.text !== "" || row.unread)
  return [...updates, ...nudgeRows(entries, now)].sort((a, b) => b.at.localeCompare(a.at))
}

// The user's latest nudge of each workstream, with what became of it. Their own act, so never unread.
function nudgeRows(entries: HomeEntry[], now: number): ActivityRow[] {
  return entries.flatMap((entry) => {
    const n = entry.nudge
    if (!n || now - Date.parse(n.at) > NUDGE_WINDOW_MS) return []
    return [
      {
        id: `${entry.workstream.id}:nudge:${n.id}`,
        title: entry.workstream.title,
        text: `${n.auto ? "Nudged automatically" : "You nudged"} · ${NUDGE_RESULT[n.state]}`,
        changes: "",
        at: n.at,
        tone: "neutral" as const,
        unread: false,
        href: `/w/${encodeURIComponent(entry.workstream.id)}`,
        kind: "nudge" as const,
      },
    ]
  })
}

export function markAllSeen(transport: TransportPort, rows: ActivityRow[]): Promise<unknown> {
  const unread = rows.filter((row) => row.unread)
  return Promise.all(unread.map((row) => transport.postReads(row.id, { action: "all" })))
}
