// Commenting on a page a client draws itself, through the composer's comment box.
import { expect, test } from "bun:test"
import type { BlockView, PageResponse } from "@threadwrangler/contract"
import {
  blockNotes,
  createPage,
  createReply,
  partsOf,
  type TransportPort,
} from "@threadwrangler/core"

const paragraph = (value: string) => ({
  type: "paragraph",
  children: [{ type: "text", value }],
})
const BLOCK = {
  id: "b",
  tree: { type: "root", children: [paragraph("First."), paragraph("Second.")] },
  interactive: null,
  answered: false,
  chosen: [],
  changed: null,
  comments: [],
} as unknown as BlockView

const [FIRST] = [...partsOf(BLOCK.tree).values()]

async function setup() {
  const kept = new Map<string, string>()
  const view = {
    thread: { id: "w", title: "W", state: "active", summary: "" },
    blocks: [BLOCK],
    events: [],
    undelivered: [],
    sends: [],
    changes: { opened: true, entries: [] },
  } as unknown as PageResponse
  const ports = {
    storage: {
      get: (key: string) => kept.get(key) ?? null,
      set: (key: string, value: string) => void kept.set(key, value),
    },
    transport: { getThread: async () => view } as unknown as TransportPort,
    network: { onOnline: () => () => {} },
    focus: { isFocused: () => true, onFocus: () => () => {} },
  }
  const reply = createReply({ thread: "w", ...ports })
  const page = createPage({ thread: "w", ports, reply })
  page.start()
  await new Promise((done) => setTimeout(done, 10))
  return { reply, page }
}

test("a tap opens the composer's box, and what is added there is a pending comment", async () => {
  const { reply, page } = await setup()
  page.comments.tap(BLOCK, FIRST?.anchor, FIRST?.lead)
  expect(reply.card.getSnapshot().box).toMatchObject({
    placeholder: "Comment on this paragraph…",
    action: "Add comment",
  })

  reply.card.type("Why?")
  reply.card.add()
  expect(page.getSnapshot().drafts.comments).toMatchObject([
    { block: "b", anchor: FIRST?.anchor, quote: "First.", text: "Why?" },
  ])
  expect(reply.card.getSnapshot().box).toBeNull()
  expect(reply.getSnapshot().page?.counts.comments).toBe(1)

  // A tap where there are comments reads them before writing more.
  page.comments.tap(BLOCK, FIRST?.anchor, FIRST?.lead)
  expect(page.getSnapshot().open).toEqual({ block: "b", anchor: FIRST?.anchor })
  expect(reply.card.getSnapshot().box).toBeNull()
})

test("typed words are not thrown away by a tap elsewhere, and Cancel closes the box", async () => {
  const { reply, page } = await setup()
  page.comments.tap(BLOCK, FIRST?.anchor, FIRST?.lead)
  reply.card.type("Half a thought")
  page.comments.tap(BLOCK, "part:paragraph:2", "Second.")
  expect(reply.card.getSnapshot().text).toBe("Half a thought")

  reply.card.cancel()
  expect(reply.card.getSnapshot().box).toBeNull()
  expect(page.getSnapshot().drafts.compose).toBeNull()
})

test("a reply to an outdated comment stays under the block, where the comment shows", () => {
  const comment = { id: "t", at: "", text: "", anchor: FIRST?.anchor, status: "outdated" as const }
  const notes = blockNotes({ changed: null, comments: [comment] }, [], partsOf(BLOCK.tree).values())
  expect(notes.placeOf({ anchor: comment.anchor, replyTo: "t" })).toBeNull()
  expect(notes.placeOf({ anchor: comment.anchor })).toBe("paragraph:1")
})

test("words picked on the page are quoted in the reply", async () => {
  const { reply, page } = await setup()
  page.quote("First.")
  expect(reply.drafts.getSnapshot().reply).toContain('"First."')
})
