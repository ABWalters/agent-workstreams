// The page's half of the drafts when the page is elsewhere: each question is a command, answered
// later or not at all.
import type { PageCommand, PageDrafts, PageResult } from "@threadwrangler/contract"
import type { Part } from "./draft-batch.ts"
import type { DraftSide, Taken } from "./sender.ts"

const WAIT_MS = 4000

export function createRemotePage(options: { silent?: () => void; waitMs?: number } = {}) {
  // How commands reach the page; absent while there is none.
  let post: ((command: PageCommand) => void) | null = null
  let seq = 0
  const waiting = new Map<number, (result: PageResult | null) => void>()

  type Ask =
    | { type: "take" }
    | { type: "clear"; drafts: PageDrafts }
    | { type: "restore"; drafts: PageDrafts }
  const ask = (command: Ask) =>
    new Promise<PageResult | null>((resolve) => {
      if (!post) return resolve(null)
      const at = ++seq
      const done = (result: PageResult | null) => {
        clearTimeout(timer)
        waiting.delete(at)
        resolve(result)
      }
      const timer = setTimeout(() => {
        done(null)
        options.silent?.()
      }, options.waitMs ?? WAIT_MS)
      waiting.set(at, done)
      post({ ...command, seq: at } as PageCommand)
    })

  const side: DraftSide = {
    async take(): Promise<Taken> {
      const result = await ask({ type: "take" })
      if (!result) return null
      return result.refused
        ? { refused: result.refused }
        : { drafts: (result.drafts ?? {}) as Part }
    },
    clear: async (sent: Part) => (await ask({ type: "clear", drafts: sent })) !== null,
    restore: async (sent: Part) => (await ask({ type: "restore", drafts: sent })) !== null,
  }

  return {
    side,
    answer: (result: PageResult) => waiting.get(result.seq)?.(result),
    attach(to: (command: PageCommand) => void) {
      post = to
    },
    // The page is gone or loading: what was asked of it gets no answer.
    detach() {
      post = null
      for (const done of [...waiting.values()]) done(null)
    },
    tell: (command: PageCommand) => post?.(command),
  }
}
