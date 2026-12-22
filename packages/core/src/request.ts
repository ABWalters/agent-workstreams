// A "start a workstream" request as Home shows it, and what the user can do with it.
import type { RequestView } from "@status-hub/contract"
import type { Notices } from "./notices.ts"
import type { StartController } from "./start.ts"
import type { TransportPort } from "./transport.ts"

// After this long with no workstream the card says the session may be busy.
export const STILL_WAITING_MS = 15 * 60 * 1000

export function requestModel(r: RequestView, now: number) {
  const left = Date.parse(r.holdUntil) - now
  const total = Date.parse(r.holdUntil) - Date.parse(r.at)
  const gone = r.toStatus === "gone"
  const stale = now - Date.parse(r.sentAt ?? r.at) > STILL_WAITING_MS
  const seconds = Math.max(0, Math.ceil(left / 1000))
  // The card's headline, in two halves: the fact, then the context.
  const [fact, context] =
    r.state === "held"
      ? ["Sending…", seconds > 0 ? `Undo for ${seconds} s.` : ""]
      : r.state === "undelivered"
        ? [
            "Not delivered.",
            gone
              ? `${r.toTitle} has ended.`
              : `${r.toTitle} could not be woken. Your message is kept.`,
          ]
        : stale
          ? ["Still waiting.", `${r.toTitle} may be busy.`]
          : ["Sent.", `Waiting for ${r.toTitle} to start the workstream.`]
  return { seconds, progress: total > 0 ? left / total : 0, gone, stale, fact, context }
}

export function createRequestActions(
  transport: TransportPort,
  start: StartController,
  notices: Notices,
) {
  const run = async (work: Promise<void>) => {
    try {
      await work
      return true
    } catch (error) {
      notices.notify({ text: (error as Error).message })
      return false
    }
  }
  return {
    // Puts the message and the session back in the composer, as they were.
    async undo(r: RequestView): Promise<boolean> {
      if (!(await run(transport.undoRequest(r.id)))) return false
      start.restore({
        text: r.text,
        to: r.to,
        ...(r.images.length > 0 ? { images: r.images } : {}),
      })
      return true
    },
    retry: (r: RequestView, to?: string) => run(transport.retryRequest(r.id, to)),
  }
}
