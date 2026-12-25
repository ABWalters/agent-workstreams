// The recent sends the one snackbar shows, saved so it follows the user across pages and reloads.
// Senders write here; a client draws `pill()` and runs its Undo.
import type { BatchItem } from "@threadwrangler/contract"
import type { StoragePort } from "./ports.ts"
import { items } from "./sent-line.ts"
import { createStore } from "./store.ts"

// How long a notice about a send that did not go through, or a late Undo, stays.
export const BAD_MS = 6000
// The hold assumed until the hub has said its own.
const DEFAULT_HOLD_MS = 5000
const KEY = "threadwrangler:sends"
const HOLD_KEY = "threadwrangler:hold-ms"

export type TrayEntry = {
  id: string
  // A batch on a thread, or a "start a thread" message.
  kind: "batch" | "start"
  thread?: string
  // The thread, or the session a start goes to.
  title: string
  // What was sent, in words: "2 answers and a reply".
  what: string
  count: number
  at: number
  // When the ring is empty (held, unsent), or when the notice leaves (refused, late).
  until: number
  ms: number
  state: "held" | "unsent" | "refused" | "late"
  // Why it was refused.
  why?: string
  // The snackbar was put away; the send goes on.
  hidden?: boolean
}

export type Pill = {
  id: string
  entry: TrayEntry
  text: string
  action: "Undo" | "Open" | null
  bad: boolean
  // Time left on the ring, and its whole length.
  left: number
  ms: number
}

const counted = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

// "a reply", "2 answers and a reply"; more than two kinds read as "4 items".
export function sentWhat(items: Pick<BatchItem, "kind">[]): string {
  const of = (kind: BatchItem["kind"]) => items.filter((i) => i.kind === kind).length
  const parts = [
    of("answer") && counted(of("answer"), "an answer", "answers"),
    of("done") && counted(of("done"), "a done step", "done steps"),
    of("leave") && counted(of("leave"), "a left out step", "left out steps"),
    of("comment") && counted(of("comment"), "a comment", "comments"),
    of("reply") && "a reply",
  ].filter(Boolean)
  return parts.length > 2 ? `${items.length} items` : parts.join(" and ")
}

// What the snackbar says about one send now; null when it says nothing. `here` is the thread
// on screen.
export function pillOf(entry: TrayEntry, now: number, here: string | null): Pill | null {
  if (entry.hidden) return null
  const away = entry.kind === "start" || entry.thread !== here
  const pill = (text: string, action: Pill["action"], bad = false): Pill => ({
    id: entry.id,
    entry,
    text,
    action,
    bad,
    left: Math.max(0, entry.until - now),
    ms: entry.ms,
  })
  if (now < entry.until) {
    if (entry.state === "refused") return pill(entry.why ?? "Not sent.", null, true)
    if (entry.state === "late") return pill("Too late to undo.", null, true)
    return pill(away ? `Sent to ${entry.title}` : `Sent ${entry.what}`, "Undo")
  }
  // The ring ran out and the hub never had it. On the page itself the card says so.
  if (entry.state !== "unsent" || now >= entry.until + BAD_MS || !away) return null
  return pill(`Not sent: ${entry.title}`, entry.thread ? "Open" : null, true)
}

// When a snackbar next says something else by time alone; null when none will. A sent one stays in
// the tray, so a client waits for this and does not ask over and over.
export function pillTurn(entries: TrayEntry[], now: number): number | null {
  const turns = entries
    .flatMap((e) => (e.state === "unsent" ? [e.until, e.until + BAD_MS] : [e.until]))
    .filter((at) => at > now)
  return turns.length > 0 ? Math.min(...turns) : null
}

// An unsent one is kept: it names a thread that still has something to post.
const spent = (e: TrayEntry, now: number) => e.state !== "unsent" && now >= e.until

export type Tray = ReturnType<typeof createTray>

export function createTray(storage: StoragePort, now: () => number = Date.now) {
  function load(): TrayEntry[] {
    try {
      return JSON.parse(storage.get(KEY) || "[]") as TrayEntry[]
    } catch {
      return []
    }
  }
  const store = createStore<TrayEntry[]>(load())
  const commit = (entries: TrayEntry[]) => {
    const kept = entries.filter((e) => !spent(e, now()))
    store.set(kept)
    try {
      storage.set(KEY, kept.length ? JSON.stringify(kept) : "")
    } catch {
      // No storage: the snackbar lasts as long as the client.
    }
  }
  const patch = (id: string, change: Partial<TrayEntry>) =>
    commit(store.getSnapshot().map((e) => (e.id === id ? { ...e, ...change } : e)))

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    // Another page of this client may have written since.
    reload: () => store.set(load()),
    // Adds a send, or replaces what was said about it.
    put(entry: TrayEntry) {
      commit([...store.getSnapshot().filter((e) => e.id !== entry.id), entry])
    },
    patch,
    hide: (id: string) => patch(id, { hidden: true }),
    remove: (id: string) => commit(store.getSnapshot().filter((e) => e.id !== id)),
    // A notice about a send that will not go, or an Undo that came too late.
    fail(id: string, state: "refused" | "late", why?: string) {
      patch(id, { state, why, hidden: false, at: now(), until: now() + BAD_MS })
    },
    // The newest send with something to say: taking it away brings the one before back.
    pill(here: string | null): Pill | null {
      const newest = [...store.getSnapshot()].sort((a, b) => b.at - a.at)
      for (const entry of newest) {
        const pill = pillOf(entry, now(), here)
        if (pill) return pill
      }
      return null
    },
    holdMs: () => Number(storage.get(HOLD_KEY)) || DEFAULT_HOLD_MS,
    learnHold(ms: number) {
      if (ms > 0) storage.set(HOLD_KEY, String(ms))
    },
  }
}

// Home's line for a thread with something the hub has not had.
export function unsentLine(entries: TrayEntry[], thread: string, now: number): string | null {
  const kept = entries
    .filter((e) => e.thread === thread && e.state === "unsent" && e.until <= now)
    .reduce((n, e) => n + e.count, 0)
  return kept ? `Not sent yet · ${items(kept)} kept` : null
}
