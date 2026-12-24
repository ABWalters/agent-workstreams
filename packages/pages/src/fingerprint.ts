// Fingerprints say which version of an Ask an answer was given to. The question text, the choice
// flag and the option ids and labels are hashed, so editing any of them reopens the question.
import { createHash } from "node:crypto"
import type { AskSpec, Interactive } from "@threadwrangler/contract"
import { messageFingerprint } from "./message.ts"

function hash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16)
}

export function askFingerprint(ask: AskSpec): string {
  return hash({
    question: ask.question,
    multi: ask.multi,
    options: ask.options.map((o) => [o.id, o.label]),
  })
}

// An ActionRequired is the same task while its label and its instructions are unchanged.
export function actionFingerprint(label: string, body: string): string {
  return hash({ action: label, body })
}

// The fingerprint an answer to this block (or to its named question) must carry to count, or
// undefined when the block has nothing to answer.
export function currentFingerprint(
  interactive: Interactive | null,
  question?: string,
): string | undefined {
  if (!interactive) return undefined
  if (interactive.type === "asks") {
    const ask = interactive.asks.find((a) => a.id === question)
    return ask ? askFingerprint(ask) : undefined
  }
  if (interactive.type === "message") return messageFingerprint(interactive)
  if (interactive.type === "action") return actionFingerprint(interactive.label, interactive.body)
  return question === undefined ? askFingerprint(interactive) : undefined
}
