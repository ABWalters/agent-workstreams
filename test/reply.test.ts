import { expect, test } from "bun:test"
import type { PageState } from "@threadwrangler/contract"
import { createReply, replyView, type StoragePort, type TransportPort } from "@threadwrangler/core"

function memory() {
  const map = new Map<string, string>()
  const port: StoragePort = { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) }
  return { map, port }
}

const page: PageState = {
  hidden: false,
  finished: false,
  open: 0,
  clear: true,
  counts: {
    answers: 0,
    done: 0,
    left: 0,
    comments: 0,
    approvals: 0,
    rejections: 0,
    skips: 0,
    marked: 0,
  },
  uploading: false,
  sent: false,
  held: null,
  undelivered: [],
  next: null,
}

const make = (storage: StoragePort) =>
  createReply({ thread: "ws", storage, transport: {} as TransportPort })

test("typing is saved a moment later, or at once when the app is put away", () => {
  const { map, port } = memory()
  const reply = make(port)
  reply.type("hel")
  reply.type("hello")
  expect(map.size).toBe(0)
  reply.save()
  expect(make(port).drafts.getSnapshot().reply).toBe("hello")
})

test("the view names the next action from the page's counts and the reply", () => {
  const reply = make(memory().port)
  const view = (written: boolean) =>
    replyView(reply.getSnapshot(), reply.sender.getSnapshot(), written)
  expect(view(false)).toBeNull()
  reply.receive({ v: 1, id: "1", type: "page.state", payload: page })
  expect(view(false)?.model.primary.action).toBe("home")
  expect(view(true)?.model.primary.label).toBe("Send reply")
})

test("a quote from the page and dictation go into the reply", () => {
  const reply = make(memory().port)
  reply.receive({ v: 1, id: "1", type: "reply.quote", payload: { quote: "this" } })
  reply.insert("yes", null)
  expect(reply.drafts.getSnapshot().reply).toBe('"this" yes')
  reply.undoDictation()
  expect(reply.drafts.getSnapshot().reply).toBe('"this" ')
})

test("after a reply the app leads to the next thread and keeps Answer beside it", () => {
  const reply = make(memory().port)
  const next = { id: "kite", title: "Kite", needs: 1, question: "Which tail?" }
  const open = { ...page, open: 2, clear: false, next }
  const view = () => replyView(reply.getSnapshot(), reply.sender.getSnapshot(), false)?.model
  reply.receive({ v: 1, id: "1", type: "page.state", payload: { ...open, sent: true } })
  expect(view()?.primary.action).toBe("next")
  expect(view()?.secondary).toEqual({ action: "answer", label: "Answer", badge: 2 })
  reply.receive({ v: 1, id: "2", type: "page.state", payload: open })
  expect(view()?.primary.action).toBe("answer")
  expect(view()?.secondary).toBeNull()
})

test("the comment box keeps its words, copies them to the page, and Add closes it", () => {
  const reply = make(memory().port)
  const posted: unknown[] = []
  reply.attachPage(
    (command) => posted.push(command),
    () => {},
  )
  const box = { key: "k", placeholder: "Comment…", action: "Add comment", images: [], arrow: 0.5 }
  const show = (text: string) =>
    reply.receive({ v: 1, id: "1", type: "comment.box", payload: { box: { ...box, text } } })
  show("")
  reply.card.type("why")
  // The page saying the same box again never takes back what was typed.
  show("w")
  expect(reply.card.getSnapshot().text).toBe("why")
  reply.card.add()
  expect(reply.card.getSnapshot().box).toBeNull()
  expect(posted).toEqual([
    { type: "comment.text", key: "k", text: "why", images: [] },
    { type: "comment.add", key: "k", text: "why", images: [] },
  ])
})
