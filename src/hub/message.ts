// What has happened to a <Message>: read from the user's decisions, never written by the agent.
// An approval covers a fingerprint of type, app, recipient, subject and text.
import { createHash } from "node:crypto"
import type {
  Interactive,
  MessageContent,
  MessageSpec,
  MessageState,
  Response,
} from "@status-hub/contract"
import { contentOf, sameContent } from "../shared/message.ts"

export type MessageInteractive = Extract<Interactive, { type: "message" }>

export function messageFingerprint(spec: MessageSpec, content: MessageContent = spec): string {
  const value = [spec.channel, spec.app ?? "", content.to, content.subject ?? "", content.body]
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16)
}

// A decision counts for the draft it was made on, and for the draft that is what was approved.
export const covers = (r: Response, fingerprint: string) =>
  r.fingerprint === fingerprint || r.approved === fingerprint

export function messageState(spec: MessageInteractive, decisions: Response[]): MessageState {
  const draft = contentOf(spec)
  const fingerprint = messageFingerprint(spec)
  const last = decisions.filter((r) => covers(r, fingerprint)).at(-1)
  const content = last?.message ? contentOf(last.message) : draft
  const base = {
    content,
    edited: !!last?.edited,
    ...(last ? { at: last.at } : {}),
    ...(last?.text ? { note: last.text } : {}),
  }
  if (spec.sent) return { ...base, status: "sent", at: spec.sent, by: "agent" }
  if (last?.decision === "sent") return { ...base, status: "sent", by: "user" }
  if (last?.decision === "reject") return { ...base, status: "rejected" }
  if (last?.decision === "skip") return { ...base, status: "skipped" }
  if (last) return { ...base, status: spec.failed ? "failed" : "approved" }
  const before = decisions.filter((r) => r.decision === "approve").at(-1)?.message
  if (!before) return { ...base, status: spec.failed ? "failed" : "waiting" }
  const previous = contentOf(before)
  return {
    ...base,
    status: "changed",
    ...(sameContent(previous, draft) ? {} : { previous }),
  }
}
