// Message: an approval covers exactly the text and recipient the user saw; the hub never sends.
import { afterEach, expect, test } from "bun:test"
import type { BatchItem, MessageContent } from "@status-hub/contract"
import { mailto } from "@status-hub/pages/message-text"
import { tempHub } from "./support.ts"

const email = (body: string, extra = 'send="agent"', to = "Mara <mara@tents.example>") =>
  `<Message type="email" to="${to}" subject="Hold the date?" ${extra}>
\`\`\`text
${body}
\`\`\`
</Message>`

let cleanup = () => {}
afterEach(() => cleanup())

function setup(mdx = email("Hi Mara")) {
  const t = tempHub({ delivered: true }, 0)
  cleanup = t.cleanup
  const ws = t.hub.create({ title: "Open day", owner: "ses_a" }).id
  t.hub.putBlock(ws, "m", mdx)
  const block = () => t.hub.view(ws).blocks[0]
  const decide = async (
    decision: "approve" | "reject" | "skip" | "sent",
    more: { edit?: MessageContent; text?: string } = {},
  ) => {
    const item: BatchItem = {
      kind: "message",
      block: "m",
      decision,
      fingerprint: block()?.fingerprint,
      ...more,
    }
    t.hub.submitBatch(ws, [item])
    await t.hub.flushHeld()
  }
  return { hub: t.hub, ws, block, decide }
}

test("a waiting message needs you; approval hands the agent the exact text", async () => {
  const { hub, ws, block, decide } = setup()
  expect(hub.list()[0]).toMatchObject({ needsYou: 1, question: "Email to approve: Hold the date?" })
  await decide("approve")
  expect(block()?.message?.status).toBe("approved")
  expect(hub.list()[0]?.needsYou).toBe(0)
  const [response] = hub.responses({ workstream: ws }).responses
  expect(response).toMatchObject({
    kind: "message",
    decision: "approve",
    current: true,
    edited: false,
    message: { to: "Mara <mara@tents.example>", subject: "Hold the date?", body: "Hi Mara" },
  })
})

test("a changed draft or recipient needs approval again", async () => {
  const { hub, ws, block, decide } = setup()
  await decide("approve")
  hub.putBlock(ws, "m", email("Hi Mara", 'send="agent"', "other@tents.example"))
  expect(block()?.message?.status).toBe("changed")
  expect(hub.list()[0]?.needsYou).toBe(1)
  expect(hub.responses({ workstream: ws }).responses[0]?.current).toBe(false)
})

test("sent= is refused unless that exact text was approved", async () => {
  const { hub, ws, block, decide } = setup()
  const sent = (body: string) => email(body, 'send="agent" sent="2026-12-23T10:00:00Z"')
  expect(() => hub.putBlock(ws, "m", sent("Hi Mara"))).toThrow(/not approved/)
  await decide("approve", {
    edit: { to: "Mara <mara@tents.example>", subject: "Hold the date?", body: "Hello Mara" },
  })
  expect(block()?.message).toMatchObject({ status: "approved", edited: true })
  expect(() => hub.putBlock(ws, "m", sent("Hi Mara"))).toThrow(/not approved/)
  hub.putBlock(ws, "m", sent("Hello Mara"))
  expect(block()?.message?.status).toBe("sent")
})

test("a stale fingerprint is rejected", async () => {
  const { hub, ws, block } = setup()
  const fingerprint = block()?.fingerprint
  hub.putBlock(ws, "m", email("Changed"))
  const item: BatchItem = { kind: "message", block: "m", decision: "approve", fingerprint }
  expect(() => hub.submitBatch(ws, [item])).toThrow()
})

test("reject and skip settle it and carry the note", async () => {
  const { hub, ws, block, decide } = setup()
  await decide("reject", { text: "Smaller one" })
  expect(block()?.message).toMatchObject({ status: "rejected", note: "Smaller one" })
  expect(hub.list()[0]?.needsYou).toBe(0)
  hub.putBlock(ws, "m", email("Hi again"))
  expect(block()?.message?.status).toBe("waiting")
  await decide("skip")
  expect(block()?.message?.status).toBe("skipped")
})

test("what the agent cannot send is the user's: no approve, only sent", async () => {
  const { block, decide, hub, ws } = setup()
  await decide("approve")
  hub.putBlock(ws, "m", email("Hi Mara", 'send="agent" failed="No mail access"'))
  expect(block()?.message?.status).toBe("failed")
  expect(hub.list()[0]?.needsYou).toBe(1)
  await expect(decide("approve")).rejects.toThrow()
  await decide("sent")
  expect(block()?.message).toMatchObject({ status: "sent", by: "user" })
  expect(hub.list()[0]?.needsYou).toBe(0)
})

test("a chat recipient cannot be edited, and addresses cannot inject into mailto", async () => {
  const chat = `<Message type="chat" app="Slack" to="Jonas" send="agent">
\`\`\`text
Hi
\`\`\`
</Message>`
  const { decide, hub, ws } = setup(chat)
  await expect(decide("approve", { edit: { to: "Someone", body: "Hi" } })).rejects.toThrow()
  expect(() => hub.putBlock(ws, "m", email("x", 'send="user"', "a@b.example?bcc=c@d.e"))).toThrow(
    /one address/,
  )
  const long = mailto({ to: "a@b.example", subject: "S", body: "x".repeat(3000) })
  expect(long).toMatchObject({ full: false, href: "mailto:a@b.example?subject=S" })
})

test("a message added again does not inherit the old approval, and sent carries its text", async () => {
  const { hub, ws, block, decide } = setup()
  await decide("approve")
  hub.removeBlock(ws, "m")
  hub.putBlock(ws, "m", email("Hi Mara"))
  expect(block()?.message?.status).toBe("waiting")
  expect(hub.responses({ workstream: ws }).responses[0]?.current).toBe(false)
  const sent = email("Hi Mara", 'send="agent" sent="2026-12-23T10:00:00Z"')
  expect(() => hub.putBlock(ws, "m", sent)).toThrow(/not approved/)
  hub.putBlock(ws, "m", email("Hi Mara", 'send="agent" failed="No access"'))
  const content = { to: "Mara <mara@tents.example>", subject: "Hold the date?", body: "Edited" }
  await decide("sent", { edit: content })
  expect(block()?.message).toMatchObject({ status: "sent", content: { body: "Edited" } })
})
