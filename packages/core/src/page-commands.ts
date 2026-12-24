// What the page does when the shell asks about its drafts.
import type { PageCommand, PageResult } from "@threadwrangler/contract"
import { type Part, pagePart } from "./draft-batch.ts"
import type { DraftStore } from "./drafts.ts"

export function answerDrafts(
  command: PageCommand,
  drafts: Pick<DraftStore, "getSnapshot" | "removeSent" | "restore">,
  refused: string | null,
): PageResult | null {
  if (command.type === "take") {
    return refused
      ? { seq: command.seq, refused }
      : { seq: command.seq, drafts: pagePart(drafts.getSnapshot()) }
  }
  if (command.type === "clear") drafts.removeSent(command.drafts as Part)
  else if (command.type === "restore") drafts.restore(command.drafts as Part)
  else return null
  return { seq: command.seq }
}
