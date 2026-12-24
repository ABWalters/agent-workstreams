// The page controller against a fake hub: an answer picked on a page leaves with the composer's Send,
// counts as answered while it is held, and comes back on Undo.
import { expect, test } from "bun:test"
import type {
  BatchItem,
  BlockView,
  FileDetail,
  PageResponse,
  PageState,
} from "@threadwrangler/contract"
import { createPage, createReply, type TransportPort } from "@threadwrangler/core"

const BLOCK: BlockView = {
  id: "q",
  kind: "Ask",
  tree: { type: "root", children: [] },
  interactive: {
    type: "ask",
    question: "Ship it?",
    multi: false,
    allowText: false,
    options: [{ id: "yes", label: "Yes", recommended: false }],
  },
  answered: false,
  chosen: [],
  fingerprint: "f1",
  changed: null,
  version: 1,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  comments: [],
}

const VIEW = {
  thread: { id: "w", title: "W", state: "active", summary: "" },
  turn: { turn: "you", since: null },
  blocks: [BLOCK],
  events: [],
  undelivered: [],
  sends: [],
  changes: { opened: true, entries: [] },
} as unknown as PageResponse

const settle = () => new Promise((done) => setTimeout(done, 10))

function setup(over: Record<string, unknown> = {}) {
  const kept = new Map<string, string>()
  const posted: BatchItem[][] = []
  const transport = {
    getThread: async () => VIEW,
    postBatch: async (_: string, items: BatchItem[]) => {
      posted.push(items)
      return { batch: "b", holdUntil: "", holdMs: 60_000 }
    },
    undoBatch: async () => {},
    ...over,
  } as unknown as TransportPort
  const ports = {
    storage: {
      get: (key: string) => kept.get(key) ?? null,
      set: (key: string, value: string) => void kept.set(key, value),
    },
    transport,
    network: { onOnline: () => () => {} },
    focus: { isFocused: () => true, onFocus: () => () => {} },
  }
  const reply = createReply({ thread: "w", ...ports })
  return { reply, page: createPage({ thread: "w", ports, reply }), posted }
}

test("an answer picked on the page is sent by the composer and Undo brings it back", async () => {
  const { reply, page, posted } = setup()
  const stop = page.start()
  await settle()
  expect(reply.getSnapshot().page?.open).toBe(1)

  page.pick(BLOCK, "yes", false)
  expect(reply.getSnapshot().page?.counts.answers).toBe(1)

  await reply.send()
  await settle()
  expect(posted).toEqual([[expect.objectContaining({ choice: ["yes"], fingerprint: "f1" })]])
  expect(page.getSnapshot().blocks[0]?.answered).toBe(true)
  expect(page.getSnapshot().drafts.answers).toEqual({})

  const send = page.getSnapshot().sends[0]?.id ?? ""
  await page.undo(send)
  await settle()
  expect(page.getSnapshot().sends).toEqual([])
  expect(page.getSnapshot().drafts.answers.q?.choice).toEqual(["yes"])
  stop()
})

test("Answer points at the first open question", async () => {
  const { reply, page } = setup()
  const stop = page.start()
  await settle()
  reply.answer()
  expect(page.getSnapshot().jump).toMatchObject({ block: "q", n: 1 })
  stop()
})

test("a step left out, a ticked action and a decided message are counted for the composer", async () => {
  const { reply, page } = setup()
  const stop = page.start()
  await settle()
  page.toggleDone(BLOCK)
  page.toggleLeave(BLOCK, "s1")
  page.setMessage(BLOCK, { decision: "approve" })
  expect(reply.getSnapshot().page?.counts).toMatchObject({ done: 1, left: 1, approvals: 1 })
  page.toggleDone(BLOCK)
  page.setMessage(BLOCK, null)
  expect(reply.getSnapshot().page?.counts).toMatchObject({ done: 0, approvals: 0 })
  stop()
})

test("an open file takes comments, and leaving it marks it read", async () => {
  const file = { id: "file:0123456789ab", path: "plan.md", version: 2, unread: "updated" }
  const read: unknown[] = []
  const block = { ...BLOCK, id: file.id, kind: "Markdown", interactive: null }
  const { page, posted } = setup({
    getThread: async () => ({ ...VIEW, files: [file] }) as unknown as PageResponse,
    getFile: async () => ({ file, block }) as unknown as FileDetail,
    markFileRead: async (...args: unknown[]) => void read.push(args),
  })
  const stop = page.start()
  await settle()

  page.openFile(file.id)
  await settle()
  page.comments.tap(block as BlockView, undefined, "the words")
  expect(page.getSnapshot().drafts.compose?.block).toBe(file.id)
  page.comments.close()
  page.comments.start(block as BlockView, "words")
  page.closeFile()
  expect(page.getSnapshot().file).toBeNull()
  expect(read).toEqual([["w", file.id, 2]])
  expect(posted).toEqual([])
  stop()
})

test("a picture on your own answer holds Send until the hub has it", async () => {
  let done = (_: string) => {}
  const { page, reply, posted } = setup({
    uploadAsset: () => new Promise<string>((resolve) => (done = resolve)),
  })
  const stop = page.start()
  await settle()

  page.answerPictures(BLOCK).addPicture({ uri: "file://a", base64: "a" })
  expect(reply.getSnapshot().page?.uploading).toBe(true)
  done("photo.jpg")
  await settle()
  expect(reply.getSnapshot().page?.uploading).toBe(false)

  await reply.send()
  expect(posted).toEqual([[expect.objectContaining({ images: ["photo.jpg"] })]])
  stop()
})

test("a link to a heading opens the section around it", async () => {
  const tree = {
    type: "root",
    children: [
      { type: "heading", depth: 2, id: "q:one", children: [{ type: "text", value: "One" }] },
      { type: "heading", depth: 3, id: "q:two", children: [{ type: "text", value: "Two" }] },
      { type: "paragraph", children: [{ type: "text", value: "words" }] },
    ],
  }
  const block = { ...BLOCK, kind: "Markdown", interactive: null, tree }
  const { page } = setup({
    getThread: async () => ({ ...VIEW, blocks: [block] }) as unknown as PageResponse,
  })
  const stop = page.start()
  await settle()

  page.showAnchor("q:two")
  expect(page.getSnapshot().jump).toMatchObject({ block: "q", anchor: "q:two" })
  stop()
})

test("the composer cannot take drafts while an answer's picture uploads", async () => {
  const { page, reply, posted } = setup({ uploadAsset: () => new Promise<string>(() => {}) })
  const stop = page.start()
  await settle()
  page.pick(BLOCK, "yes", false)
  page.answerPictures(BLOCK).addPicture({ uri: "file://a", base64: "a" })

  await reply.send()
  await settle()
  expect(posted).toEqual([])
  stop()
})

test("a removed question's failed upload no longer holds Send", async () => {
  const ask = (id: string) => ({ id, question: id, multi: false, allowText: true, options: [] })
  const group = (...ids: string[]) =>
    ({
      ...VIEW,
      blocks: [{ ...BLOCK, kind: "Asks", interactive: { type: "asks", asks: ids.map(ask) } }],
    }) as unknown as PageResponse
  let view = group("a", "b")
  const { page, reply } = setup({
    getThread: async () => view,
    uploadAsset: async () => {
      throw new Error("too big")
    },
  })
  const stop = page.start()
  await settle()
  page.answerPictures(page.getSnapshot().blocks[0] as BlockView, "b").addPicture({
    uri: "file://a",
    base64: "a",
  })
  await settle()
  expect(reply.getSnapshot().page?.uploading).toBe(true)

  view = group("a")
  await page.refresh()
  expect(reply.getSnapshot().page?.uploading).toBe(false)
  stop()
})

test("a stored diff is read through the page", async () => {
  const { page } = setup({ getAssetText: async () => "--- a/x" })
  const stop = page.start()
  await settle()
  page.loadText("x.diff")
  await settle()
  expect(page.getSnapshot().texts["x.diff"]).toBe("--- a/x")
  stop()
})
