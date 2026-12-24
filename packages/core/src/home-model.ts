// Home, derived: what the hub sent plus the user's choices, as the groups and words Home shows.
import {
  type DisplayKind,
  displayStatus,
  type HomeEntry,
  type HomeResponse,
  needsYou,
  type WorkstreamState,
} from "@status-hub/contract"
import { sentLine } from "./sent-line.ts"
import { filterEntries } from "./session-filter.ts"

export type Tone = "neutral" | "attention" | "done" | "you"
export type FeedItem = { at: string; tone: Tone; text: string; meta?: string; id?: string }
// How the last read went. `readAt` is when what is shown was read.
export type Link = { offline: boolean; readAt: number | null }
export type HomeTab = "needs" | "moving" | "idle"
export type AwayView = "snoozed" | "archived"

export const HOME_TABS: { id: HomeTab; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "moving", label: "With agent" },
  { id: "idle", label: "Idle" },
]

// The tab and the away list live in the address's hash. Without a known one it is Needs you, even
// when nothing waits there.
export function parseRoute(hash: string): { tab: HomeTab; awayView: AwayView | null } {
  const name = hash.replace(/^#/, "")
  return {
    tab: HOME_TABS.find((t) => t.id === name)?.id ?? "needs",
    awayView: name === "snoozed" || name === "archived" ? name : null,
  }
}

const finished = (e: HomeEntry) => e.workstream.state === "finished"
const startedForYou = (e: HomeEntry) => !!e.workstream.request && !e.changes.opened

// A tone from a status: a stored state, or a display kind (the feed uses the display kind).
export function toneOf(state: string): Tone {
  if (state === "waiting" || state === "needs" || state === "blocked") return "attention"
  if (state === "finished") return "done"
  return "neutral"
}

// The orb's motion for a display kind: waiting on you breathes, with agent swirls.
function orbStateOf(kind: DisplayKind): WorkstreamState {
  if (kind === "needs") return "waiting"
  if (kind === "agent") return "active"
  return kind
}

// One card.
export function rowModel(entry: HomeEntry, now = Date.now()) {
  const w = entry.workstream
  const display = displayStatus(w.state, entry.turn)
  const open = w.state !== "finished"
  // Blocks changed since the user last read them.
  const unseen = entry.changes.fresh + entry.changes.updated
  return {
    display,
    // The second line: what is on its way to the agent, or the summary. Then the time.
    line: entry.sent ? sentLine(entry.sent, now) : w.summary,
    sending: !!entry.sent,
    at: entry.latestNote?.at ?? w.updatedAt,
    orb: orbStateOf(display.kind),
    blocked: display.kind === "blocked",
    isNew: !!w.request && !entry.changes.opened,
    updated: open && unseen > 0 ? `${unseen} updated` : null,
    needs:
      open && entry.needsYou > 0
        ? `${entry.needsYou} ${entry.needsYou === 1 ? "needs" : "need"} you`
        : null,
  }
}

export const snoozedOf = (entries: HomeEntry[]) =>
  entries
    .filter((e) => e.workstream.snoozed)
    // Those waiting for a reply have no time and go last.
    .sort((a, b) => {
      const [x, y] = [a.workstream.snoozed?.until, b.workstream.snoozed?.until]
      return x && y ? x.localeCompare(y) : Number(!x) - Number(!y)
    })
export const archivedOf = (entries: HomeEntry[]) =>
  entries
    .filter((e) => e.workstream.archived)
    .sort((a, b) =>
      (b.workstream.archived?.at ?? "").localeCompare(a.workstream.archived?.at ?? ""),
    )

const feedOf = (entries: HomeEntry[]): FeedItem[] =>
  entries
    .flatMap((e) =>
      e.latestNote
        ? [
            {
              at: e.latestNote.at,
              tone: toneOf(displayStatus(e.workstream.state, e.turn).kind),
              text: e.latestNote.text,
              meta: e.workstream.title,
              id: e.workstream.id,
            },
          ]
        : [],
    )
    .sort((a, b) => b.at.localeCompare(a.at))

function briefOf(need: number, here: boolean): string {
  if (need === 0) return `Nothing needs you${here ? " here" : ""}.`
  return need === 1 ? "1 thing needs you." : `${need} need you.`
}

const IDLE_WORD: Record<HomeTab, string> = {
  needs: "needs you",
  moving: "is with the agent",
  idle: "is idle",
}

export function deriveHome(
  read: HomeResponse | undefined,
  picked: string[],
  route: { tab: HomeTab; awayView: AwayView | null },
  link: Link = { offline: false, readAt: null },
  // A view of one session (the side panel): the filter is fixed, and nothing says it is on.
  only: string | null = null,
) {
  // A hub from before Snooze, Archive and read marks sends no away list: nothing of it is shown.
  const outdated = !!read && read.away === undefined
  const data = outdated ? undefined : read
  const all = data?.home ?? []
  const sessions = data?.sessions ?? []
  const every = filterEntries(all, picked)
  // A workstream the user asked for and has not opened yet sits at the top, where its waiting card
  // was, until it is opened. After that it is a plain card in its tab.
  const fresh = every.filter(startedForYou)
  const entries = every.filter((e) => !startedForYou(e))
  const groups = {
    needs: entries.filter(needsYou),
    moving: entries.filter((e) => !needsYou(e) && !finished(e)),
    idle: entries.filter(finished),
  }
  const counts = {
    needs: groups.needs.length,
    moving: groups.moving.length,
    idle: groups.idle.length,
  }
  const away = filterEntries(data?.away ?? [], picked)
  const shown = groups[route.tab]
  const where =
    picked.length === 1
      ? (sessions.find((s) => s.id === picked[0])?.title ?? "that session")
      : `these ${picked.length} sessions`
  // What waits on you in sessions the filter hides.
  const hidden = all.filter(needsYou).length - every.filter(needsYou).length
  return {
    ...route,
    picked,
    all,
    ...link,
    // When this was derived: a request's card appears with time alone.
    now: Date.now(),
    // Nothing has been read yet, and nothing has failed.
    loading: !read && !link.offline,
    outdated,
    sessions,
    requests: (data?.requests ?? []).filter((r) => !only || r.to === only),
    fresh,
    shown,
    // With the agent, whichever tab is open.
    moving: groups.moving,
    counts,
    count: entries.length + fresh.length,
    brief: briefOf(counts.needs, !only && picked.length > 0),
    // Said when the open tab has no cards and a filter is on.
    nothingHere: !only && picked.length > 0 ? `Nothing ${IDLE_WORD[route.tab]} in ${where}.` : null,
    elsewhere:
      !only && picked.length > 0 && hidden > 0
        ? `${hidden} more ${hidden === 1 ? "needs" : "need"} you in other sessions`
        : null,
    feed: feedOf(entries),
    away,
    snoozed: snoozedOf(away),
    archived: archivedOf(away),
    empty: entries.length === 0 && away.length === 0,
  }
}

export type HomeSnapshot = ReturnType<typeof deriveHome>
