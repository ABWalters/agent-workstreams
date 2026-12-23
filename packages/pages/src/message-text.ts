// What a <Message> is, shared by the hub and the viewer: its limits, its checks and the link
// that opens it in the user's own mail app.
import type { MessageContent, MessageSpec } from "@status-hub/contract"

export const MESSAGE_LIMITS = { to: 200, subject: 150, body: 5000, app: 30, failed: 150 } as const

// Some mail apps cut a long mailto link.
export const MAILTO_MAX = 1800

// "a@b.example" or "Name <a@b.example>". No "?", "&" or ",": nothing may add to a mailto link.
const ADDRESS = /^[^\s<>,;?&"]+@[^\s<>,;?&"]+$/
const NAMED = /^([^<>]*)<([^<>]+)>$/

export function recipient(to: string): { name: string; address: string } {
  const named = NAMED.exec(to.trim())
  if (named) return { name: named[1]?.trim() ?? "", address: named[2]?.trim() ?? "" }
  return { name: "", address: to.trim() }
}

// The first thing wrong with a message's words or recipient, or null.
export function contentProblem(channel: "email" | "chat", content: MessageContent): string | null {
  const { to, subject, body } = content
  const lines = { to, ...(channel === "email" ? { subject: subject ?? "" } : {}) }
  for (const [key, value] of Object.entries(lines)) {
    const max = MESSAGE_LIMITS[key as "to" | "subject"]
    if (!value.trim()) return `a message needs ${key}=`
    if (/[\r\n]/.test(value)) return `${key}= must be one line`
    if (value.length > max) return `${key}= is ${value.length} characters; the limit is ${max}`
  }
  if (channel === "email" && !ADDRESS.test(recipient(to).address)) {
    return 'to= of an email is one address: "a@b.example" or "Name <a@b.example>"'
  }
  if (!body.trim()) return "a message needs its text"
  if (body.length > MESSAGE_LIMITS.body) {
    return `the text is ${body.length} characters; the limit is ${MESSAGE_LIMITS.body}`
  }
  return null
}

export function contentOf(spec: MessageSpec | MessageContent): MessageContent {
  return {
    to: spec.to,
    ...(spec.subject !== undefined ? { subject: spec.subject } : {}),
    body: spec.body,
  }
}

export function sameContent(a: MessageContent, b: MessageContent): boolean {
  return a.to === b.to && (a.subject ?? "") === (b.subject ?? "") && a.body === b.body
}

// A mailto link with the whole message, or only address and subject when that would be too long.
export function mailto(content: MessageContent): { href: string; full: boolean } {
  const address = encodeURIComponent(recipient(content.to).address).replace("%40", "@")
  const head = `mailto:${address}?subject=${encodeURIComponent(content.subject ?? "")}`
  const href = `${head}&body=${encodeURIComponent(content.body.replaceAll("\n", "\r\n"))}`
  return href.length <= MAILTO_MAX ? { href, full: true } : { href: head, full: false }
}

// What Home, the wake text and the Sent card call a message.
export function messageName(spec: MessageSpec | (MessageContent & { channel: string })): string {
  if (spec.channel === "email") return `Email to approve: ${spec.subject ?? ""}`
  return `Message to approve: ${recipient(spec.to).name || spec.to}`
}
