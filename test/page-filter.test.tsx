import { afterAll, beforeAll, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
const realFetch = globalThis.fetch

beforeAll(() => {
  dom = installDom("http://hub.test/thread/ws")
})
afterAll(() => {
  globalThis.fetch = realFetch
  dom.restore()
})

const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 10))
  expect(check()).toBe(true)
}

const thread = {
  id: "ws",
  title: "Beds",
  state: "active",
  summary: "",
  owner: "ses_a",
  updatedAt: "2026-12-25T10:00:00Z",
}

test("a thread page says the queue is filtered, when nothing is left, and clears it", async () => {
  const { Page } = await import("../src/ui/Page.tsx")
  const { render } = await import("solid-js/web")
  localStorage.setItem("threadwrangler:home-sessions", JSON.stringify(["ses_gone"]))
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = String(input)
    if (path === "/api/home") {
      return Response.json({ home: [], away: [], sessions: [], requests: [] })
    }
    if (path.startsWith("/api/threads/ws")) {
      return Response.json({
        thread,
        blocks: [],
        events: [],
        notes: [],
        archives: [],
        sends: [],
        undelivered: [],
        turn: { turn: "you", since: null },
        changes: { opened: true, entries: [] },
        holder: null,
      })
    }
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const host = document.createElement("div")
  document.body.appendChild(host)
  const dispose = render(() => <Page id="ws" />, host)
  const line = () => host.querySelector("[data-filter]")
  await until(() => !!line()?.textContent?.includes("Nothing else to go to"))
  expect(line()?.textContent).toContain("1 session no longer listed")
  const clear = [...host.querySelectorAll("button")].find((b) => b.textContent === "Clear")
  clear?.click()
  expect(line()).toBeNull()
  expect(localStorage.getItem("threadwrangler:home-sessions")).toBe("[]")
  dispose()
})
