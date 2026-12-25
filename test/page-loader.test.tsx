import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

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
  Reflect.deleteProperty(window, "threadwranglerShellLoader")
  document.body.innerHTML = ""
  sessionStorage.clear()
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

// The page's read answers 500; Home never answers.
function failing() {
  let reads = 0
  globalThis.fetch = (async (input: string) => {
    if (input !== "/api/threads/ws") return new Promise<Response>(() => {})
    reads++
    return new Response("{}", { status: 500 })
  }) as unknown as typeof fetch
  return () => reads
}

async function open() {
  const root = document.createElement("div")
  document.body.append(root)
  dispose = render(() => <Page id="ws" />, root)
  await settle()
  return root
}

describe("a page that does not open", () => {
  test("says so under the title Home showed, and reads again on Try again", async () => {
    sessionStorage.setItem("threadwrangler:titles", JSON.stringify({ ws: "Garden" }))
    const reads = failing()
    const root = await open()
    expect(root.querySelector("h1")?.textContent).toBe("Garden")
    expect(root.textContent).toContain("This page did not open.")
    const again = [...root.querySelectorAll("button")].find((b) => b.textContent === "Try again")
    again?.click()
    await settle()
    expect(reads()).toBe(2)
  })

  test("in the app, the page draws nothing and tells the shell", async () => {
    failing()
    const sent: unknown[] = []
    Object.assign(window, { threadwranglerShellLoader: true })
    window.threadwranglerNative = { capabilities: ["drafts"], send: (m) => sent.push(m) }
    const root = await open()
    expect(root.textContent).not.toContain("This page did not open.")
    expect(sent).toContainEqual(expect.objectContaining({ type: "page.failed" }))
    window.threadwranglerNative = undefined
  })
})
