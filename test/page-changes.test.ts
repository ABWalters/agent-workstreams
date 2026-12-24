// Change marks and closed sections on a page a client draws itself.
import { expect, test } from "bun:test"
import type { BlockView, PageResponse, ReadRequest } from "@status-hub/contract"
import {
  comparedParts,
  createPage,
  createReply,
  foldId,
  partsOf,
  sectionState,
  sectionsOf,
  type TransportPort,
  treeDiff,
} from "@status-hub/core"

const text = (value: string) => [{ type: "text", value }]
const BLOCK = {
  id: "b",
  tree: {
    type: "root",
    children: [
      { type: "heading", depth: 2, children: text("Risks") },
      { type: "paragraph", children: text("Slow first request.") },
    ],
  },
  interactive: null,
  answered: false,
  chosen: [],
  changed: null,
  comments: [],
} as unknown as BlockView

async function setup() {
  const kept = new Map<string, string>()
  const posted: ReadRequest[] = []
  const view = {
    workstream: { id: "w", title: "W", state: "active", summary: "" },
    blocks: [BLOCK],
    events: [],
    undelivered: [],
    sends: [],
    changes: { opened: true, entries: [{ id: "b", kind: "new", version: 2, read: false }] },
  } as unknown as PageResponse
  const ports = {
    storage: {
      get: (key: string) => kept.get(key) ?? null,
      set: (key: string, value: string) => void kept.set(key, value),
    },
    transport: {
      getWorkstream: async () => view,
      postReads: async (_: string, request: ReadRequest) => {
        posted.push(request)
        return true
      },
    } as unknown as TransportPort,
    network: { onOnline: () => () => {} },
    focus: { isFocused: () => true, onFocus: () => () => {} },
  }
  const reply = createReply({ workstream: "w", ...ports })
  const page = createPage({ workstream: "w", ports, reply })
  const stop = page.start()
  await new Promise((done) => setTimeout(done, 10))
  return { page, posted, kept, stop }
}

test("a change is unread until read, and can be marked unread again", async () => {
  const { page, posted, stop } = await setup()
  const marks = () => page.getSnapshot().changes
  expect(marks().unread.map((m) => m.id)).toEqual(["b"])

  page.changes.readAll()
  expect(marks().unread).toEqual([])
  expect(marks().marks.b).toMatchObject({ read: true, badge: "shown" })
  expect(posted).toEqual([{ action: "read", items: [{ id: "b", version: 2 }] }])

  page.changes.markUnread("b")
  expect(marks().unread.map((m) => m.id)).toEqual(["b"])
  expect(page.changes.held().has("b")).toBe(true)
  stop()
})

test("a closed section is remembered, and stays open while a comment is written in it", async () => {
  const { page, kept, stop } = await setup()
  const [section] = [...sectionsOf(BLOCK.tree, BLOCK).byHeading.values()]
  if (!section) throw new Error("no section")
  page.folds.set([{ id: foldId("b", section), hashes: section.hashes }], true)
  expect(page.getSnapshot().folds["b/2:Risks:1"]).toEqual(section.hashes)
  expect(kept.get("status-hub:folds:w")).toContain("2:Risks:1")

  const parts = partsOf(BLOCK.tree)
  const paragraph = [...parts.values()][1]
  const from = { stored: section.hashes, block: BLOCK, pending: [], parts }
  expect(sectionState(section, from).closed).toBe(true)
  expect(sectionState(section, { ...from, writing: paragraph?.anchor }).closed).toBe(false)
  stop()
})

test("with changes shown, a piece keeps the anchor it has on the block as it is", () => {
  const paragraph = (value: string) => ({ type: "paragraph", children: text(value) })
  const before = { type: "root", children: [paragraph("Old and gone."), paragraph("It stays.")] }
  const now = { type: "root", children: [paragraph("It stays."), paragraph("And one more.")] }
  const shown = treeDiff(before, now)?.tree
  if (!shown) throw new Error("no diff")
  const anchors = (parts: ReturnType<typeof partsOf>) => [...parts.values()].map((p) => p.anchor)
  expect(anchors(comparedParts(shown, now))).toEqual(anchors(partsOf(now)))
})
