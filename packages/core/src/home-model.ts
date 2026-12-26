// Home, derived: what the hub sent plus the user's choices, as the groups and words Home shows.
import {
  type DisplayKind,
  displayStatus,
  type HomeEntry,
  type HomeResponse,
  needsYou,
  type SessionSummary,
  type ThreadState,
} from "@threadwrangler/contract"
import { planView } from "./plan.ts"
import { sentLine } from "./sent-line.ts"
import { inSessions } from "./session-filter.ts"
import { statusLine } from "./status-line.ts"

export type Tone = "neutral" | "attention" | "done" | "you"
export type FeedItem = {
  at: string
  tone: Tone
  text: string
  meta?: string
  id?: string
  server?: string
}
// How the last read went. `readAt` is when what is shown was read.
export type Link = { offline: boolean; readAt: number | null }
// "needs" is the You tab, "moving" the Agent tab. The ids are the hash names, kept as they were.
export type HomeTab = "needs" | "moving"
export type AwayView = "snoozed" | "archived"

export const HOME_TABS: { id: HomeTab; label: string }[] = [
  { id: "needs", label: "You" },
  { id: "moving", label: "Agent" },
]

// The tab and the away list live in the address's hash. Without a known one it is You, even when
// nothing waits there. A hash from before the Idle tab (#idle) lands here too.
export function parseRoute(hash: string): { tab: HomeTab; awayView: AwayView | null } {
  const name = hash.replace(/^#/, "")
  return {
    tab: HOME_TABS.find((t) => t.id === name)?.id ?? "needs",
    awayView: name === "snoozed" || name === "archived" ? name : null,
  }
}

const finished = (e: HomeEntry) => e.thread.state === "finished"
const startedForYou = (e: HomeEntry) => !!e.thread.request && !e.changes.opened

// A tone from a status: a stored state, or a display kind (the feed uses the display kind).
export function toneOf(state: string): Tone {
  if (state === "waiting" || state === "needs" || state === "blocked") return "attention"
  if (state === "finished") return "done"
  return "neutral"
}

// The orb's motion for a display kind: waiting on you breathes, with agent swirls.
function orbStateOf(kind: DisplayKind): ThreadState {
  if (kind === "needs") return "waiting"
  if (kind === "agent") return "active"
  return kind
}

// One card.
export function rowModel(entry: HomeEntry, now = Date.now()) {
  const w = entry.thread
  const display = displayStatus(w.state, entry.turn)
  const open = w.state !== "finished"
  // Blocks changed since the user last read them.
  const unseen = entry.changes.fresh + entry.changes.updated
  const status = statusLine(w, entry.latestNote, entry.stale, now)
  return {
    display,
    plan: planView(w, { stale: entry.stale, needs: display.kind === "needs" }, now),
    // Under the title: what is on its way to the agent, or the status line. Then its age.
    line: entry.sent ? sentLine(entry.sent, now) : status.text,
    sending: !!entry.sent,
    old: !entry.sent && status.old,
    at: status.at,
    age: status.age,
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
    .filter((e) => e.thread.snoozed)
    // Those waiting for a reply have no time and go last.
    .sort((a, b) => {
      const [x, y] = [a.thread.snoozed?.until, b.thread.snoozed?.until]
      return x && y ? x.localeCompare(y) : Number(!x) - Number(!y)
    })
export const archivedOf = (entries: HomeEntry[]) =>
  entries
    .filter((e) => e.thread.archived)
    .sort((a, b) => (b.thread.archived?.at ?? "").localeCompare(a.thread.archived?.at ?? ""))

const feedOf = (entries: (HomeEntry & { server?: string })[]): FeedItem[] =>
  entries
    .flatMap((e) =>
      e.latestNote
        ? [
            {
              at: e.latestNote.at,
              tone: toneOf(displayStatus(e.thread.state, e.turn).kind),
              text: e.latestNote.text,
              meta: e.thread.title,
              id: e.thread.id,
              ...(e.server ? { server: e.server } : {}),
            },
          ]
        : [],
    )
    .sort((a, b) => b.at.localeCompare(a.at))

function briefOf(need: number, here: boolean): string {
  if (need === 0) return `Nothing needs you${here ? " here" : ""}.`
  return need === 1 ? "1 thing needs you." : `${need} need you.`
}

// What a filter leaves in, and how to say it. `where` is null without a filter.
export type Narrow = {
  shows: (entry: HomeEntry) => boolean
  where: string | null
  // Ends "3 more need you …".
  outside: string
}

function bySessions(picked: string[], sessions: SessionSummary[]): Narrow {
  const one = sessions.find((s) => s.id === picked[0])?.title ?? "that session"
  const where = picked.length === 1 ? one : `these ${picked.length} sessions`
  return {
    shows: (entry) => inSessions(entry, picked),
    where: picked.length > 0 ? where : null,
    outside: "in other sessions",
  }
}

const WAITING_WORD: Record<HomeTab, string> = {
  needs: "needs you",
  moving: "is with the agent",
}

export function deriveHome(
  read: HomeResponse | undefined,
  picked: string[],
  route: { tab: HomeTab; awayView: AwayView | null },
  link: Link = { offline: false, readAt: null },
  // A view of one session (the side panel): the filter is fixed, and nothing says it is on.
  only: string | null = null,
  // Several servers narrow by more than sessions.
  narrow?: Narrow,
) {
  // A hub from before Snooze, Archive and read marks sends no away list: nothing of it is shown.
  const outdated = !!read && read.away === undefined
  const data = outdated ? undefined : read
  const all = data?.home ?? []
  const sessions = data?.sessions ?? []
  const by = narrow ?? bySessions(picked, sessions)
  const every = all.filter(by.shows)
  // A thread the user asked for and has not opened yet sits at the top, where its waiting card
  // was, until it is opened. After that it is a plain card in its tab.
  const fresh = every.filter(startedForYou)
  const entries = every.filter((e) => !startedForYou(e))
  // Finished threads are never "needs you", even if a stale status says so. They sit at the bottom
  // of the You tab, and are not counted in it.
  const groups = {
    needs: entries.filter((e) => !finished(e) && needsYou(e)),
    moving: entries.filter((e) => !finished(e) && !needsYou(e)),
    finished: entries.filter(finished),
  }
  const counts = {
    needs: groups.needs.length,
    moving: groups.moving.length,
  }
  const away = (data?.away ?? []).filter(by.shows)
  const shown = groups[route.tab]
  // Shown under the You tab's cards, under a "Finished" heading. Nothing on the Agent tab, and
  // nothing in the Snoozed or Archived lists.
  const finishedShown = route.tab === "needs" && !route.awayView ? groups.finished : []
  // What waits on you where the filter hides it.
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
    finished: finishedShown,
    // With the agent, whichever tab is open.
    moving: groups.moving,
    counts,
    count: entries.length + fresh.length,
    brief: briefOf(counts.needs, !only && by.where !== null),
    // Said when the open tab has no cards and a filter is on.
    nothingHere:
      !only && by.where !== null ? `Nothing ${WAITING_WORD[route.tab]} in ${by.where}.` : null,
    elsewhere:
      !only && by.where !== null && hidden > 0
        ? `${hidden} more ${hidden === 1 ? "needs" : "need"} you ${by.outside}`
        : null,
    feed: feedOf(entries),
    away,
    snoozed: snoozedOf(away),
    archived: archivedOf(away),
    empty: entries.length === 0 && away.length === 0,
  }
}

export type HomeSnapshot = ReturnType<typeof deriveHome>
