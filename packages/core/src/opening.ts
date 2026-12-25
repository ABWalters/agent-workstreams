// The first opening of a thread's page: when a loader shows, when it says the hub is slow and
// when it gives up. A live re-read is not an opening. The design is in docs/design/.
import { createStore } from "./store.ts"

export const OPENING_DELAY_MS = 300
export const OPENING_SLOW_MS = 5000
export const OPENING_GIVE_UP_MS = 20_000

export type OpeningPhase = "waiting" | "loading" | "slow" | "failed" | "offline" | "ready"

export type Opening = {
  phase: OpeningPhase
  // The loader was on screen when the page arrived, so it has something to leave from.
  shown: boolean
}

export type OpeningPlatform = {
  offline?: () => boolean
  // Returns the cancel.
  after?: (ms: number, run: () => void) => () => void
}

const timeout = (ms: number, run: () => void) => {
  const timer = setTimeout(run, ms)
  return () => clearTimeout(timer)
}

export function createOpening({ offline = () => false, after = timeout }: OpeningPlatform = {}) {
  const store = createStore<Opening>({ phase: "waiting", shown: false })
  let cancels: (() => void)[] = []
  const cancel = () => {
    for (const stop of cancels) stop()
    cancels = []
  }
  const to = (phase: OpeningPhase) => store.set({ phase, shown: phase !== "waiting" })
  const stopped = () => {
    const { phase } = store.getSnapshot()
    return phase === "failed" || phase === "offline"
  }
  // Also after the page was here: an app's web view can lose it on a reload.
  const fail = () => {
    cancel()
    to(offline() ? "offline" : "failed")
  }
  // A retry shows the loader at once.
  const retry = () => {
    const { phase } = store.getSnapshot()
    if (phase === "ready") return
    cancel()
    if (phase === "waiting") cancels.push(after(OPENING_DELAY_MS, () => to("loading")))
    else to("loading")
    cancels.push(after(OPENING_SLOW_MS, () => to("slow")))
    cancels.push(after(OPENING_GIVE_UP_MS, fail))
  }
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    // Each read before the page is here: one already under way keeps its clock.
    begin() {
      if (cancels.length === 0 || stopped()) retry()
    },
    // "Try again": the clock starts over.
    retry,
    // The page is here: it wins over every other state.
    arrived() {
      const { phase, shown } = store.getSnapshot()
      if (phase === "ready") return
      cancel()
      store.set({ phase: "ready", shown: shown && !stopped() })
    },
    fail,
    dispose: cancel,
  }
}

export type OpeningController = ReturnType<typeof createOpening>

export function openingWords(phase: OpeningPhase): { title: string; detail: string } | null {
  if (phase === "slow") return { title: "Still opening.", detail: "The server is slow to answer." }
  if (phase === "failed") {
    return {
      title: "This page did not open.",
      detail: "The server did not answer. Your drafts are safe on this device.",
    }
  }
  if (phase === "offline") {
    return {
      title: "You are offline.",
      detail: "The page opens by itself when the connection is back.",
    }
  }
  return null
}
