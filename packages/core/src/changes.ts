// The page's change marks. The hub says what is unread and what keeps a lasting mark; this adds what
// was read during this visit: its badge shows with a tick for a while and then goes, and a removed
// block's line stays until the page is left (or the app was away for half an hour).
import type { ChangeEntry, PageChanges, ReadRequest } from "@threadwrangler/contract"
import { createStore } from "./store.ts"

export const BADGE_MS = 4000
export const FADE_MS = 600
const AWAY_MS = 30 * 60_000

// `badge` is "shown", "leaving" (fading out) or "gone"; a lasting mark of an earlier visit is gone.
export type Mark = ChangeEntry & { badge: "shown" | "leaving" | "gone" }

export type ChangesSnapshot = {
  marks: Record<string, Mark>
  unread: Mark[]
  // A page never opened before gets one "New page" badge and no block marks.
  newPage: boolean
}

export function createChanges(post: (request: ReadRequest) => Promise<boolean>) {
  let server: PageChanges | undefined
  const visit = new Map<string, Mark>()
  // Marked unread by hand: not read again until it has left the screen once.
  const held = new Set<string>()
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let newPage = false
  let away = 0

  const derive = (): ChangesSnapshot => {
    const marks: Record<string, Mark> = {}
    for (const entry of server?.entries ?? []) {
      marks[entry.id] = { ...entry, badge: entry.read ? "gone" : "shown" }
    }
    for (const [id, mine] of visit) {
      const theirs = marks[id]
      // A later edit or removal of a block read in this visit is unread again.
      const later = theirs?.version !== mine.version || theirs?.kind !== mine.kind
      if (theirs && !theirs.read && later) continue
      // The hub ended the round this was read in. Only a removed block's line stays for the visit.
      if (!theirs && mine.read && mine.kind !== "removed") continue
      marks[id] = mine
    }
    return { marks, unread: Object.values(marks).filter((m) => !m.read), newPage }
  }
  const store = createStore<ChangesSnapshot>(derive())
  const update = () => store.set(derive())
  const markOf = (id: string) => store.getSnapshot().marks[id]

  const later = (ms: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      run()
    }, ms)
    timers.add(timer)
  }
  const fade = (id: string) => {
    const badge = (to: Mark["badge"]) => {
      const mine = visit.get(id)
      if (!mine?.read) return
      visit.set(id, { ...mine, badge: to })
      update()
    }
    later(BADGE_MS, () => {
      badge("leaving")
      later(FADE_MS, () => badge("gone"))
    })
  }

  // The hub keeps the record: what it did not take goes back to what it says.
  const send = async (request: ReadRequest, ids: string[]) => {
    if (await post(request)) return
    for (const id of ids) {
      held.delete(id)
      visit.delete(id)
    }
    update()
  }

  const read = (ids: string[]) => {
    const list = ids.flatMap((id) => {
      const mark = markOf(id)
      return mark && !mark.read ? [mark] : []
    })
    if (list.length === 0) return
    for (const mark of list) {
      held.delete(mark.id)
      visit.set(mark.id, { ...mark, read: true, badge: "shown" })
      fade(mark.id)
    }
    update()
    void send({ action: "read", items: list.map(({ id, version }) => ({ id, version })) }, ids)
  }

  const clear = () => {
    for (const timer of timers) clearTimeout(timer)
    timers.clear()
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    server(changes: PageChanges | undefined) {
      server = changes
      update()
    },
    held: (): ReadonlySet<string> => held,
    release(id: string) {
      held.delete(id)
    },
    read,
    readAll: () => read(store.getSnapshot().unread.map((m) => m.id)),
    markUnread(...ids: string[]) {
      const list = ids.flatMap((id) => markOf(id) ?? [])
      if (list.length === 0) return
      for (const mark of list) {
        held.add(mark.id)
        visit.set(mark.id, { ...mark, read: false, badge: "shown" })
      }
      update()
      const known = list.map((m) => m.id)
      void send({ action: "unread", ids: known }, known)
    },
    // Records a first visit. `quiet` reads everything, for a finished page, which shows no marks.
    open(changes: PageChanges, quiet: boolean) {
      if (!changes.opened) {
        if (!quiet) newPage = true
        update()
        void post({ action: "open" })
      } else if (quiet && changes.entries.some((e) => !e.read)) {
        void post({ action: "all" })
      }
    },
    // The page left the screen, and came back.
    hidden() {
      away = Date.now()
    },
    shown() {
      if (!away || Date.now() - away < AWAY_MS) return
      visit.clear()
      newPage = false
      update()
    },
    dispose: clear,
  }
}

export type ChangesStore = ReturnType<typeof createChanges>
