import { afterAll, afterEach, beforeAll, expect, test } from "bun:test"
import type { FileEntry, TreeNode } from "@threadwrangler/contract"
import { markdownTree } from "@threadwrangler/pages/file"
import { installDom } from "../testing/dom.ts"

// A page with attached files: what shows as a row or a link, and the reader over it.

let dom: ReturnType<typeof installDom>
let Page: typeof import("../src/ui/Page.tsx").Page
let render: typeof import("solid-js/web").render
let dispose: (() => void) | undefined
const realFetch = globalThis.fetch

beforeAll(async () => {
  dom = installDom("http://hub.test/thread/ws")
  Page = (await import("../src/ui/Page.tsx")).Page
  render = (await import("solid-js/web")).render
})
afterAll(() => dom.restore())
afterEach(() => {
  dispose?.()
  globalThis.fetch = realFetch
  document.body.innerHTML = ""
  localStorage.clear()
  history.replaceState(null, "", "/thread/ws")
})

const at = new Date().toISOString()
const file = (n: string, path: string, title: string): FileEntry => ({
  id: `file:${n.repeat(12)}`,
  path,
  title,
  kind: "plan",
  format: "markdown",
  state: "ok",
  fromMain: false,
  unread: "new",
  changedAt: at,
  stateAt: null,
  version: 1,
})
const plan = file("a", "docs/plan.md", "The plan")
const test_ = file("b", "docs/test.md", "Battery test")
const loose = file("c", "docs/loose.md", "Loose end")

const block = (id: string, tree: TreeNode) => ({
  id,
  kind: "Markdown",
  tree,
  interactive: null,
  answered: false,
  chosen: [],
  changed: null,
  version: 1,
  createdAt: at,
  updatedAt: at,
  comments: [],
})
const page = "Read it:\n\ndocs/plan.md\n\nAs `docs/test.md` shows, not docs/other.md."
const view = {
  thread: {
    id: "ws",
    title: "Maps",
    state: "waiting",
    summary: "",
    createdAt: at,
    updatedAt: at,
  },
  blocks: [block("text", markdownTree(page, "text"))],
  events: [],
  notes: [],
  archives: [],
  turn: { turn: "you", since: null },
  undelivered: [],
  changes: { opened: true, entries: [] },
  holder: null,
  sends: [],
  stale: null,
  nudges: [],
  files: [plan, test_, loose],
}

async function until(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`never true: ${document.body.innerHTML}`)
}

function open() {
  const read: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = decodeURIComponent(String(input))
    if (path === "/api/threads/ws") return Response.json(view)
    if (path === `/api/threads/ws/files/${plan.id}`) {
      const tree = markdownTree(
        "# The plan\n\nSee [the test](test.md) and [gone](no.md). [Down](#end).\n\n## End",
        plan.id,
      )
      return Response.json({ file: plan, block: block(plan.id, tree) })
    }
    if (path.endsWith("/read")) read.push(path)
    if (path === "/api/home") return Response.json({ home: [], sessions: [], requests: [] })
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const host = document.createElement("div")
  host.id = "app"
  document.body.append(host)
  dispose = render(() => <Page id="ws" />, host)
  return { host, read }
}

const rows = (root: ParentNode) =>
  [...root.querySelectorAll("button.file-row .file-title")].map((e) => e.textContent)
const links = (root: ParentNode) =>
  [...root.querySelectorAll("a.file-link")].map((e) => e.textContent)

test("a path alone is a row, in a sentence a link, unmentioned under Other files", async () => {
  const { host } = open()
  await until(() => rows(host).length > 0)
  expect(rows(host)).toEqual(["The plan", "Loose end"])
  expect(links(host)).toEqual(["Battery test"])
  expect(host.textContent).toContain("Other files")
  expect(host.textContent).toContain("not docs/other.md")
})

test("a row opens the reader at its own address; closing returns and marks it read", async () => {
  const { host, read } = open()
  await until(() => rows(host).length > 0)
  host.querySelector<HTMLButtonElement>("button.file-row")?.click()
  const reader = () => document.querySelector<HTMLElement>("[data-reader]")
  await until(() => !!reader()?.textContent?.includes("See"))
  expect(location.hash).toBe(`#${plan.id.replace(":", "-")}`)
  // A link to an attached file opens here; one to any other file is only words.
  expect(links(reader() as HTMLElement)).toEqual(["Battery test"])
  expect(reader()?.querySelector('a[href="no.md"]')).toBeNull()
  // A heading link moves inside the file and leaves its address alone.
  const jump = [...(reader()?.querySelectorAll("a") ?? [])].find((a) => a.textContent === "Down")
  expect(jump?.getAttribute("href")).toStartWith("#")
  jump?.click()
  expect(location.hash).toBe(`#${plan.id.replace(":", "-")}`)
  expect(reader()).not.toBeNull()
  reader()?.querySelector<HTMLButtonElement>('[aria-label="Close the file"]')?.click()
  await until(() => !reader())
  await until(() => read.length === 1)
})
