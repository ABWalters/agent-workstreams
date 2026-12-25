// The delivery log: what happened to a send and to the subscriptions, the same in both modes. A
// line holds ids, times and fixed reason codes. It never holds page contents, what the user wrote,
// emails, tokens or an error's message: each of those can carry the others.
import type { Batch } from "@threadwrangler/contract"

export const NO_LISTENER = "no agent is listening"
export const NO_OWNER = "this thread has no owning session"
export const HUB_STOPPED = "the server stopped before the nudge was sent"

export type Reason = "no_listener" | "listener_lost" | "no_owner" | "hub_stopped" | "wake_failed"

export type LogFact = {
  event:
    | "send_stored"
    | "routed"
    | "not_delivered"
    | "undone"
    | "read"
    | "answered"
    | "subscribed"
    | "unsubscribed"
    | "listener_lost"
    | "events_error"
    | "streams_closed"
    | "error"
  thread?: string
  batch?: string
  subscription?: string
  session?: string
  nudge?: boolean
  items?: number
  route?: "event" | "wake" | "pickup"
  reason?: Reason
  // Where an error happened, in our own words.
  where?: string
  tool?: string
  status?: number
}

export type LogLine = LogFact & { at: string; error?: string; stack?: string[] }

// `cause` is the error itself, with its message. Only a log on the user's own machine may print it.
export type LogSink = (line: LogLine, cause?: unknown) => void

// Some ids come from a caller, so anything that does not look like one is not written.
const ID = /^[A-Za-z0-9_-]{1,64}$/
const IDS = ["thread", "batch", "subscription", "session", "tool"] as const

export function logLine(fact: LogFact, cause?: unknown, at = new Date()): LogLine {
  const line: LogLine = { at: at.toISOString(), ...fact }
  for (const key of IDS) {
    const value = line[key]
    if (!value) delete line[key]
    else if (!ID.test(value)) line[key] = "?"
  }
  if (cause === undefined) return line
  const error = cause instanceof Error ? cause : undefined
  line.error = error && ID.test(error.name) ? error.name : "unknown"
  const frames = framesOf(error)
  if (frames?.length) line.stack = frames.slice(0, 8).map((l) => l.trim())
  return line
}

// The stack's frames, never its message: that may run over several lines that look like frames.
// A stack the message cannot be found in is left out whole.
function framesOf(error: Error | undefined): string[] | undefined {
  const stack = error?.stack
  if (!error || !stack) return undefined
  const at = stack.indexOf(error.message)
  if (at < 0) return undefined
  const rest = stack.slice(at + error.message.length)
  return rest.split("\n").filter((l) => /^\s+at .+:\d+:\d+\)?$/.test(l))
}

// What writing `now` over `was` means for delivery.
export function batchFacts(was: Batch | undefined, now: Batch): LogFact[] {
  const ids = { thread: now.thread, batch: now.id, ...(now.nudge ? { nudge: true } : {}) }
  const facts: LogFact[] = []
  if (!was) facts.push({ event: "send_stored", ...ids, items: now.items })
  if (now.state === "sent" && was?.state !== "sent") {
    facts.push({ event: "routed", ...ids, route: now.wake?.via, session: now.listener })
  }
  const failed = now.wake?.reason
  if (now.state === "undelivered" && (was?.state !== now.state || was.wake?.reason !== failed)) {
    facts.push({ event: "not_delivered", ...ids, reason: reasonOf(was, failed) })
  }
  if (now.state === "undone" && was?.state !== "undone") facts.push({ event: "undone", ...ids })
  if (now.pickedAt && !was?.pickedAt) facts.push({ event: "read", ...ids })
  if (now.ackedAt && !was?.ackedAt) facts.push({ event: "answered", ...ids })
  return facts
}

function reasonOf(was: Batch | undefined, reason: string | undefined): Reason {
  if (reason === NO_LISTENER) return was?.state === "sent" ? "listener_lost" : "no_listener"
  if (reason === NO_OWNER) return "no_owner"
  if (reason === HUB_STOPPED) return "hub_stopped"
  return "wake_failed"
}
