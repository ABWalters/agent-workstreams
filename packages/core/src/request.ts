// A "start a workstream" request as Home shows it, and what the user can do with it.
import type { RequestView } from "@status-hub/contract"
import type { Notices } from "./notices.ts"
import type { TransportPort } from "./transport.ts"

// After this long with no workstream the card says the session may be busy.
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
        : ["Sent.", `Waiting for ${r.toTitle} to start the workstream.`]
  return { gone, stale, fact, context }
}

// Whether Home draws a request's card. A message that went through ("Sent") draws nothing: the
// snackbar confirms it, and the workstream takes the card's place once the agent creates it. A
// message that failed, or has waited too long, stays visible so the user can act on it.
export function showsRequestCard(r: RequestView, now: number): boolean {
  if (r.unsent || r.state === "undelivered") return true
  if (r.state !== "held" && r.state !== "waiting") return false
  return requestModel(r, now).stale
}

export function createRequestActions(transport: TransportPort, notices: Notices) {
  return {
    async retry(r: RequestView, to?: string): Promise<boolean> {
      try {
        await transport.retryRequest(r.id, to)
        return true
      } catch (error) {
        notices.notify({ text: (error as Error).message })
        return false
      }
    },
  }
}
