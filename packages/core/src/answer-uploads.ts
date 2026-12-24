// Pictures on their way to the hub for your own answer to a question, for a client that draws the
// page itself. Kept by question, so they go on when its card shows another one.
import { answerKey, type BlockView } from "@threadwrangler/contract"
import type { DraftStore } from "./drafts.ts"
import type { TransportPort } from "./transport.ts"
import { createUploads, type UploadState } from "./uploads.ts"

const NONE: UploadState = { uploads: [], problem: null }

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
    // A block that left the page takes its pictures along, so they cannot hold Send back.
    keep(blocks: BlockView[]) {
      const live = new Set(blocks.filter((b) => !b.answered).map((b) => b.id))
      states = Object.fromEntries(
        Object.entries(states).filter(([key]) => live.has(key.split("/")[0] ?? key)),
      )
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
