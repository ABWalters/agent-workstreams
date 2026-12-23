// The page's marks. The hub says what is unread and what keeps a lasting mark; this adds what was
// read during this visit: its badge shows with a tick for a while and then goes, and a removed
// block's line stays until the page is left (or the app was hidden for half an hour).

import type { ChangeEntry, PageChanges, ReadRequest } from "@status-hub/contract"
import { type Accessor, createMemo, createSignal, onCleanup } from "solid-js"
import { postReads } from "./api.ts"
import { watchReading } from "./reading.ts"

export const BADGE_MS = 4000
export const FADE_MS = 600
const AWAY_MS = 30 * 60_000

// `badge` is "shown", "leaving" (fading out) or "gone"; a lasting mark of an earlier visit is gone.
export type Mark = ChangeEntry & { badge: "shown" | "leaving" | "gone" }

export function createChanges(
  workstream: string,
  server: Accessor<PageChanges | undefined>,
  covered: () => boolean,
) {
  const [visit, setVisit] = createSignal<ReadonlyMap<string, Mark>>(new Map())
  const [newPage, setNewPage] = createSignal(false)
  const held = new Set<string>()
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const change = (id: string, mark: (old: Mark | undefined) => Mark | undefined) =>
    setVisit((map) => {
      const next = new Map(map)
      const value = mark(map.get(id))
      if (value) next.set(id, value)
      return next
    })

  const marks = createMemo<Record<string, Mark>>(() => {
    const out: Record<string, Mark> = {}
    for (const entry of server()?.entries ?? []) {
      out[entry.id] = { ...entry, badge: entry.read ? "gone" : "shown" }
    }
    for (const [id, mine] of visit()) {
      const theirs = out[id]
      // A later edit or removal of a block read in this visit is unread again.
      const later = theirs?.version !== mine.version || theirs?.kind !== mine.kind
      if (theirs && !theirs.read && later) continue
      // The hub ended the round this was read in. Only a removed block's line stays for the visit.
      if (!theirs && mine.read && mine.kind !== "removed") continue
      out[id] = mine
    }
    return out
  })
  const unread = createMemo(() => Object.values(marks()).filter((m) => !m.read))

  const later = (ms: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      run()
    }, ms)
    timers.add(timer)
  }
  const fade = (id: string) => {
    const badge = (to: Mark["badge"]) =>
      change(id, (m) => (m?.read ? { ...m, badge: to } : undefined))
    later(BADGE_MS, () => {
      badge("leaving")
      later(FADE_MS, () => badge("gone"))
    })
  }

  // The hub keeps the record: what it did not take goes back to what it says.
  const post = async (request: ReadRequest, ids: string[]) => {
    if (await postReads(workstream, request)) return
    for (const id of ids) {
      held.delete(id)
      change(id, () => undefined)
    }
  }

  const read = (ids: string[]) => {
    const list = ids.flatMap((id) => {
      const mark = marks()[id]
      return mark && !mark.read ? [mark] : []
    })
    if (list.length === 0) return
    for (const mark of list) {
      held.delete(mark.id)
      change(mark.id, () => ({ ...mark, read: true, badge: "shown" }))
      fade(mark.id)
    }
    const items = list.map(({ id, version }) => ({ id, version }))
    void post({ action: "read", items }, ids)
  }

  const markUnread = (...ids: string[]) => {
    const list = ids.flatMap((id) => marks()[id] ?? [])
    if (list.length === 0) return
    for (const mark of list) {
      held.add(mark.id)
      change(mark.id, () => ({ ...mark, read: false, badge: "shown" }))
    }
    const known = list.map((m) => m.id)
    void post({ action: "unread", ids: known }, known)
  }

  let away = 0
  const onVisibility = () => {
    if (document.visibilityState !== "visible") away = Date.now()
    else if (away && Date.now() - away >= AWAY_MS) {
      setVisit(new Map())
      setNewPage(false)
    }
  }
  document.addEventListener("visibilitychange", onVisibility)
  const stop = watchReading({
    unread: () => unread().map(({ id, version }) => ({ id, version })),
    held: () => held,
    release: (id) => held.delete(id),
    covered,
    read,
  })
  onCleanup(() => {
    stop()
    document.removeEventListener("visibilitychange", onVisibility)
    for (const timer of timers) clearTimeout(timer)
  })

  return {
    marks,
    unread,
    newPage,
    read,
    markUnread,
    readAll: () => read(unread().map((m) => m.id)),
    // Records a first visit. `quiet` reads everything, for a finished page, which shows no marks.
    open(changes: PageChanges, quiet: boolean) {
      if (!changes.opened) {
        if (!quiet) setNewPage(true)
        void postReads(workstream, { action: "open" })
      } else if (quiet && changes.entries.some((e) => !e.read)) {
        void postReads(workstream, { action: "all" })
      }
    },
  }
}

export type Changes = ReturnType<typeof createChanges>
