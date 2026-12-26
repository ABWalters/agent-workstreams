// Home's controller: it reads the hub, keeps the reading current and holds the user's choices. A
// view renders `getSnapshot()` and calls the commands; it decides nothing itself.

import { QueryClient, QueryObserver } from "@tanstack/query-core"
import type { HomeResponse } from "@threadwrangler/contract"
import { createDeadline } from "./deadline.ts"
import { deriveHome, type HomeSnapshot, type HomeTab, type Link, parseRoute } from "./home-model.ts"
import { coalesce, connectLive } from "./live.ts"
import { STALE_RECHECK_MS } from "./nudge.ts"
import type { Ports } from "./ports.ts"
import { keepRows } from "./rows.ts"
import { FILTER_KEY, initialSessions, sessionsFromUrl } from "./session-filter.ts"
import { createStore } from "./store.ts"

const REQUEST_CLOCK_MS = 30_000
const KEPT = "home-read"

type Kept = { data: HomeResponse; readAt: number }

function kept(storage: Ports["storage"]): Kept | null {
  try {
    const value = JSON.parse(storage.get(KEPT) ?? "null") as Partial<Kept> | null
    return Array.isArray(value?.data?.home) && typeof value.readAt === "number"
      ? (value as Kept)
      : null
  } catch {
    return null
  }
}

export type HomeController = ReturnType<typeof createHome>

export function createHome(
  ports: Ports,
  // Where the user arrived: the address's query and hash (an app passes empty strings).
  at: { search: string; hash: string },
  // How re-reads asked for close together become one.
  frame?: (cb: () => void) => unknown,
  // Show this session's threads only. The user's remembered filter is left alone.
  only: string | null = null,
  // Keep the last reading on this device, to show it where the server cannot be reached.
  { keep = false } = {},
) {
  const before = keep ? kept(ports.storage) : null
  let data: HomeResponse | undefined = before?.data
  let picked = only ? [only] : initialSessions(at.search, ports.storage)
  // A filter named in the address is remembered, so the queue on thread pages keeps it.
  if (!only && sessionsFromUrl(at.search) !== null) {
    ports.storage.set(FILTER_KEY, JSON.stringify(picked))
  }
  let route = parseRoute(at.hash)
  let link: Link = { offline: false, readAt: before?.readAt ?? null }
  // `read` is what the server sent, for a client that puts several together.
  const derive = () => ({ ...deriveHome(data, picked, route, link, only), read: data })
  const store = createStore(derive())
  const render = () => store.set(derive())

  const client = new QueryClient()
  const late = createDeadline(() => refresh())
  const observer = new QueryObserver<HomeResponse>(client, {
    queryKey: ["home"],
    queryFn: () => ports.transport.getHome(),
    retry: false,
    networkMode: "always",
    // A re-read keeps each unchanged row's object, so the row is not remounted.
    structuralSharing: (prev, next) => {
      const before = prev as HomeResponse | undefined
      const after = next as HomeResponse
      return { ...after, home: keepRows(before?.home, after.home, (e) => e.thread.id) }
    },
  })
  // Cancelling first: a read already under way may predate the write that asks for this one.
  // Resolves once the new reading is in.
  const refresh = () =>
    client.cancelQueries({ queryKey: ["home"] }).then(async () => {
      await observer.refetch()
    })

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    refresh,
    // Reads Home and keeps it current. Returns the stop.
    start() {
      const off = observer.subscribe((result) => {
        const offline = result.isError
        const readAt = result.dataUpdatedAt || link.readAt
        const same = result.data === data && offline === link.offline
        link = { offline, readAt }
        // A failed read keeps what was here.
        data = result.data ?? data
        if (keep && result.data && !offline) {
          ports.storage.set(KEPT, JSON.stringify({ data, readAt }))
        }
        if (!same) render()
        if (!same) late.set((data?.home ?? []).map((e) => e.sent?.unreadIn))
      })
      // A write re-reads Home only when it can change Home's list. A lost connection always re-reads.
      const reread = coalesce(refresh, frame)
      const disconnect = connectLive(
        {
          change: (change) => {
            if (change.home) reread()
          },
          resync: reread,
        },
        ports,
      )
      // Time passing changes which threads are stale, and no write says so: read now and then.
      const tick = setInterval(refresh, STALE_RECHECK_MS)
      // A request's card appears after a long wait, which no read and no write announces.
      const clock = setInterval(() => {
        if (data?.requests?.length) render()
      }, REQUEST_CLOCK_MS)
      return () => {
        clearInterval(clock)
        late.clear()
        clearInterval(tick)
        disconnect()
        off()
        client.clear()
      }
    },
    // The session filter: which main chats' threads Home shows, remembered on this device.
    chooseSessions(ids: string[]) {
      if (only) return
      picked = ids
      ports.storage.set(FILTER_KEY, JSON.stringify(ids))
      render()
    },
    // Choosing a tab also leaves an away list, which the wide layout shows beside the tabs.
    choose(tab: HomeTab) {
      route = { tab, awayView: null }
      render()
    },
    // The address changed under us (back, forward, a link).
    navigate(hash: string) {
      route = parseRoute(hash)
      render()
    },
  }
}
