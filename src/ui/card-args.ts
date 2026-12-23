// The arguments the chat card sends to respond_from_card. Every field the user typed goes with the
// answer; the card has no other way to send them.
import type { Reply } from "./api.ts"

export function respondArguments(workstream: string, body: Reply) {
  return {
    workstream,
    block: body.block,
    kind: body.kind,
    question: body.question,
    choice: body.choice ?? [],
    text: body.text ?? "",
    ...(body.skipped ? { skipped: true } : {}),
    ...(body.fingerprint ? { fingerprint: body.fingerprint } : {}),
  }
}
