// The `answers` event (MCP Events, SEP-3415, experimental in the SDK). An agent subscribes to one
// thread and is told, with ids only, that a batch of the user's answers is ready; it then reads
// them with get_responses. The SDK asks `check` for events after a cursor, and the cursor is a
// batch number. Which subscription hears of a batch is the hub's routing (@threadwrangler/rules chooseListener);
// the hub also keeps the list of live subscriptions, fed by the hooks below.
import { EventsError, EventsExtension } from "@modelcontextprotocol/server/ext/events"
import { guide } from "@threadwrangler/guidance"
import { type AnswersRead, HubError, type LogFact } from "@threadwrangler/rules"
import { z } from "zod"

// What the event layer needs from a hub. The local hub and the hosted service both fit it.
export type AnswersSource = {
  get(thread: string): { state: string }
  answersAfter(
    thread: string,
    session: string,
    cursor: string | null,
    opts: { maxEvents?: number; maxAgeMs?: number },
  ): Promise<AnswersRead>
  listen(id: string, thread: string, session: string): Promise<void>
  unlisten(id: string): Promise<void>
  listenerIds(thread: string): string[]
  subscribe(listener: (change: { thread: string }) => void): () => void
  note(fact: LogFact, cause?: unknown): void
}

export const ANSWERS = "answers"

// How often a push stream asks for new events, and how often a poll client is told to come back.
export type Timing = { checkMs: number; pollMs: number }
const DEFAULT_TIMING: Timing = { checkMs: 1000, pollMs: 3000 }

// The event's fields, described in packages/guidance/text/hints/answers-event.md.
const schema = guide("hints/answers-event")
const field = (section: string, name: string) => schema.item(section, name)

const Arguments = z.object({
  thread: z.string().describe(field("Arguments", "thread")),
  session: z.string().optional().describe(field("Arguments", "session")),
})

const Payload = z.object({
  thread: z.string(),
  batch: z.number().int().describe(field("Payload", "batch")),
  count: z.number().int().describe(field("Payload", "count")),
  kind: z.literal("nudge").optional().describe(field("Payload", "kind")),
  text: z.string().optional().describe(field("Payload", "text")),
})

export function createEvents(
  hub: AnswersSource,
  timing: Timing = DEFAULT_TIMING,
  // A hosted hub names the signed-in subscriber; the local one has no sign-in.
  getPrincipal?: NonNullable<ConstructorParameters<typeof EventsExtension>[0]>["getPrincipal"],
): EventsExtension {
  const events = new EventsExtension({
    getPrincipal,
    checkIntervalMs: timing.checkMs,
    defaultNextPollMs: timing.pollMs,
    onerror: (error) => hub.note({ event: "events_error" }, error),
  })
  const answers = events.registerEvent(ANSWERS, {
    description:
      'A batch of the user\'s answers on a thread is ready: read the answers with get_responses. Or, with kind "nudge", the user asks where an idle thread stands: follow its text.',
    inputSchema: Arguments,
    payloadSchema: Payload,
    check: async (ctx, args, cursor) => {
      // A hub may drop a listener that went quiet. The SDK still holds the subscription and does
      // not call onSubscribe again, so asking again puts the listener back.
      if (!hub.listenerIds(args.thread).includes(ctx.subscriptionId)) {
        await asEventsError(hub, args.thread, () =>
          hub.listen(ctx.subscriptionId, args.thread, args.session ?? ""),
        )
      }
      const read = await asEventsError(hub, args.thread, () =>
        hub.answersAfter(args.thread, args.session ?? "", cursor, {
          maxEvents: ctx.maxEvents,
          maxAgeMs: ctx.maxAgeMs,
        }),
      )
      return { ...read, nextPollMs: timing.pollMs }
    },
    onSubscribe: async (ctx, args) => {
      const state = await asEventsError(hub, args.thread, async () => hub.get(args.thread).state)
      if (state === "finished") throw new EventsError("forbidden", "this thread is finished")
      await hub.listen(ctx.subscriptionId, args.thread, args.session ?? "")
    },
    onUnsubscribe: (ctx) => hub.unlisten(ctx.subscriptionId),
  })

  // Finishing a thread ends its subscriptions.
  hub.subscribe(({ thread }) => {
    const ids = hub.listenerIds(thread)
    if (ids.length === 0 || !isFinished(hub, thread)) return
    for (const subscriptionId of ids) {
      void answers.terminate(new EventsError("forbidden", "this thread is finished"), {
        subscriptionId,
      })
    }
  })
  return events
}

function isFinished(hub: AnswersSource, thread: string): boolean {
  try {
    return hub.get(thread).state === "finished"
  } catch {
    return false
  }
}

// A hub error becomes the events error a subscriber can act on.
async function asEventsError<T>(
  hub: AnswersSource,
  thread: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run()
  } catch (error) {
    const status = error instanceof HubError ? error.status : undefined
    hub.note({ event: "events_error", thread, status }, error)
    if (error instanceof HubError) {
      throw new EventsError(error.status === 404 ? "notFound" : "forbidden", error.message)
    }
    throw error
  }
}
