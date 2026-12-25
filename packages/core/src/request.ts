// A "start a thread" request as Home shows it, and what the user can do with it.
import type { RequestView } from "@threadwrangler/contract"
import type { Notices } from "./notices.ts"
import type { Retrying } from "./retry-words.ts"
import { createStore } from "./store.ts"
import type { TransportPort } from "./transport.ts"

// After this long with no thread the card says the session may be busy.
export const STILL_WAITING_MS = 15 * 60 * 1000

export function requestModel(r: RequestView, now: number) {
  const gone = r.toStatus === "gone"
  const stale = now - Date.parse(r.sentAt ?? r.at) > STILL_WAITING_MS
  // The card's headline, in two halves: the fact, then the context.
  const [fact, context] =
    r.state === "undelivered"
      ? [
          "Not delivered.",
          gone
            ? `${r.toTitle} has ended.`
            : `${r.toTitle} could not be woken. Your message is kept.`,
        ]
      : stale
        ? ["Still waiting.", `${r.toTitle} may be busy.`]
        : ["Sent.", `Waiting for ${r.toTitle} to start the thread.`]
  return { gone, stale, fact, context }
}

// Whether Home draws a request's card. A message that went through ("Sent") draws nothing: the
// snackbar confirms it, and the thread takes the card's place once the agent creates it. A
// message that failed, or has waited too long, stays visible so the user can act on it.
export function showsRequestCard(r: RequestView, now: number): boolean {
  if (r.unsent || r.state === "undelivered") return true
  if (r.state !== "held" && r.state !== "waiting") return false
  return requestModel(r, now).stale
}

// Retry for start-thread requests. A request is busy until Home has been read again, so its card
// shows where the try ended.
export function createRequestActions(
  transport: Pick<TransportPort, "retryRequest">,
  notices: Pick<Notices, "notify">,
) {
  const store = createStore<Record<string, Retrying>>({})
  const put = (id: string, retry: Retrying) => store.set({ ...store.getSnapshot(), [id]: retry })

  async function attempt(id: string, work: () => Promise<unknown>, reread: () => unknown) {
    if (store.getSnapshot()[id]?.busy) return false
    put(id, { busy: true, at: null })
    try {
      await work()
      await reread()
      return true
    } catch (error) {
      notices.notify({ text: (error as Error).message })
      return false
    } finally {
      put(id, { busy: false, at: Date.now() })
    }
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    retry: (r: RequestView, reread: () => unknown, to?: string) =>
      attempt(r.id, () => transport.retryRequest(r.id, to), reread),
    // A message the server never had is posted again.
    tryNow: (r: RequestView, post: () => Promise<unknown>, reread: () => unknown) =>
      attempt(r.id, post, reread),
  }
}
