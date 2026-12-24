// The `answers` event (MCP Events, SEP-3415, experimental in the SDK). An agent subscribes to one
// workstream and is told, with ids only, that a batch of the user's answers is ready; it then reads
// them with get_responses. The SDK asks `check` for events after a cursor, and the cursor is a
// batch number. Which subscription hears of a batch is the hub's routing (@status-hub/rules chooseListener);
// the hub also keeps the list of live subscriptions, fed by the hooks below.
import { EventsError, EventsExtension } from "@modelcontextprotocol/server/ext/events"
import { type AnswersRead, HubError } from "@status-hub/rules"
import { z } from "zod"

// What the event layer needs from a hub. The local hub and the hosted service both fit it.
export type AnswersSource = {
  get(workstream: string): { state: string }
  answersAfter(
    workstream: string,
    session: string,
    cursor: string | null,
    opts: { maxEvents?: number; maxAgeMs?: number },
  ): Promise<AnswersRead>
  listen(id: string, workstream: string, session: string): Promise<void>
  unlisten(id: string): Promise<void>
  listenerIds(workstream: string): string[]
  subscribe(listener: (change: { workstream: string }) => void): () => void
}

export const ANSWERS = "answers"

// How often a push stream asks for new events, and how often a poll client is told to come back.
export type Timing = { checkMs: number; pollMs: number }
const DEFAULT_TIMING: Timing = { checkMs: 1000, pollMs: 3000 }

const Arguments = z.object({
  workstream: z.string().describe("The workstream whose answers you want."),
  session: z
    .string()
    .optional()
    .describe("Your own session id, when you have one: answers for you are routed by it."),
})

const Payload = z.object({
  workstream: z.string(),
  batch: z.number().int().describe("The batch number: the cursor."),
  count: z.number().int().describe("How many items the batch holds."),
  kind: z.literal("nudge").optional().describe('"nudge": the user asks for an update; see text.'),
  text: z.string().optional().describe("On a nudge: what to do. Follow it; read no answers."),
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
    onerror: (error) => console.warn(`status-hub events: ${error.message}`),
  })
  const answers = events.registerEvent(ANSWERS, {
    description:
      'A batch of the user\'s answers on a workstream is ready: read the answers with get_responses. Or, with kind "nudge", the user asks where an idle workstream stands: follow its text.',
    inputSchema: Arguments,
    payloadSchema: Payload,
    check: async (ctx, args, cursor) => {
      // A hub may drop a listener that went quiet. The SDK still holds the subscription and does
      // not call onSubscribe again, so asking again puts the listener back.
      if (!hub.listenerIds(args.workstream).includes(ctx.subscriptionId)) {
        await asEventsError(() =>
          hub.listen(ctx.subscriptionId, args.workstream, args.session ?? ""),
        )
      }
      const read = await asEventsError(() =>
        hub.answersAfter(args.workstream, args.session ?? "", cursor, {
          maxEvents: ctx.maxEvents,
          maxAgeMs: ctx.maxAgeMs,
        }),
      )
      return { ...read, nextPollMs: timing.pollMs }
    },
    onSubscribe: async (ctx, args) => {
      const state = await asEventsError(async () => hub.get(args.workstream).state)
      if (state === "finished") throw new EventsError("forbidden", "this workstream is finished")
      await hub.listen(ctx.subscriptionId, args.workstream, args.session ?? "")
    },
    onUnsubscribe: (ctx) => hub.unlisten(ctx.subscriptionId),
  })

  // Finishing a workstream ends its subscriptions.
  hub.subscribe(({ workstream }) => {
    const ids = hub.listenerIds(workstream)
    if (ids.length === 0 || !isFinished(hub, workstream)) return
    for (const subscriptionId of ids) {
      void answers.terminate(new EventsError("forbidden", "this workstream is finished"), {
        subscriptionId,
      })
    }
  })
  return events
}

function isFinished(hub: AnswersSource, workstream: string): boolean {
  try {
    return hub.get(workstream).state === "finished"
  } catch {
    return false
  }
}

// A hub error becomes the events error a subscriber can act on.
async function asEventsError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof HubError) {
      throw new EventsError(error.status === 404 ? "notFound" : "forbidden", error.message)
    }
    throw error
  }
}
