// What has happened to a <Message>: read from the user's decisions, never written by the agent.
// An approval covers a fingerprint of type, app, recipient, subject and text.
import { createHash } from "node:crypto"
import type {
  HubEvent,
  Interactive,
  MessageContent,
  MessageSpec,
  MessageState,
  Response,
} from "@threadwrangler/contract"
import { storedAnswerKey } from "@threadwrangler/contract"
import { contentOf, sameContent } from "./message-text.ts"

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

// The keys a stored decision settles (see decisionKey): every one but an approval also settles a
// message the agent failed to send.
export function decisionKeys(d: {
  block?: string | null
  decision?: string
  fingerprint?: string
  approved?: string
}): string[] {
  const prints = [d.fingerprint ?? "", ...(d.approved ? [d.approved] : [])]
  const all = d.decision === "approve" ? prints : [...prints, ...prints.map((p) => `done:${p}`)]
  return all.map((p) => storedAnswerKey(d.block ?? "", undefined, p))
}

// The key that says this draft of a message is already decided. A failed send is the user's to
// finish, so the approval it had does not count.
export function decisionKey(
  block: string,
  message: { failed?: string },
  fingerprint: string,
): string {
  return storedAnswerKey(block, undefined, message.failed ? `done:${fingerprint}` : fingerprint)
}

export function decisionsOn(events: HubEvent[], block: string): Response[] {
  return events.filter(
    (e): e is Response => e.type === "response" && e.kind === "message" && e.block === block,
  )
}
