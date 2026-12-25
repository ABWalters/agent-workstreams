// Pictures on their way to the hub for your own answer to a question, for a client that draws the
// page itself. Kept by question, so they go on when its card shows another one.
import { answerKey, type BlockView } from "@threadwrangler/contract"
import { settledAnswer } from "./block-state.ts"
import type { DraftStore } from "./drafts.ts"
import type { TransportPort } from "./transport.ts"
import { createUploads, type UploadState } from "./uploads.ts"

const NONE: UploadState = { uploads: [], problem: null }

// The answer keys of a block's questions that still take an answer.
function openKeys(block: BlockView): string[] {
  const { interactive } = block
  if (block.answered) return []
  if (interactive?.type !== "asks") return [block.id]
  return interactive.asks
    .filter((a) => !settledAnswer(block, a.id))
    .map((a) => answerKey(block.id, a.id))
}

export function createAnswerUploads(options: {
  thread: string
  transport: Pick<TransportPort, "uploadAsset">
  drafts: DraftStore
  fingerprint: (block: BlockView, question?: string) => string | undefined
  changed: () => void
}) {
  const { drafts, changed } = options
  let states: Record<string, UploadState> = {}
  return {
    states: () => states,
    uploading: () => Object.values(states).some((s) => s.uploads.length > 0),
    // A question that left the page, or was answered, takes its pictures along: they have no card
    // left to retry or remove them on, and must not hold Send back.
    keep(blocks: BlockView[]) {
      const live = new Set(blocks.flatMap(openKeys))
      states = Object.fromEntries(Object.entries(states).filter(([key]) => live.has(key)))
    },
    for(block: BlockView, question?: string) {
      const key = answerKey(block.id, question)
      const get = () => states[key] ?? NONE
      return createUploads({
        thread: options.thread,
        transport: options.transport,
        get,
        set(change) {
          states = { ...states, [key]: { ...get(), ...change } }
          changed()
        },
        images: () => drafts.getSnapshot().answers[key]?.images ?? [],
        setImages: (names) =>
          drafts.setAnswerImages(block.id, names, question, options.fingerprint(block, question)),
      })
    },
  }
}
