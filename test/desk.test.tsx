import { afterAll, beforeAll, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
const realFetch = globalThis.fetch
beforeAll(() => {
  dom = installDom()
})
afterAll(() => {
  globalThis.fetch = realFetch
  dom.restore()
})

const entry = (id: string, title: string) => ({
  workstream: { id, title, state: "waiting", summary: "", owner: "ses_a", updatedAt: "" },
  turn: { turn: "you", since: null },
  needsYou: 1,
  latestNote: null,
  question: null,
  changes: { opened: true, fresh: 0, updated: 0 },
  sent: null,
  stale: null,
  nudge: null,
})

const snoozed = { ...entry("seed", "Seed order").workstream, snoozed: { at: "", open: [] } }

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`never true: ${document.body.textContent}`)
}

test("a row opens its page beside the list, and [ hides the list", async () => {
  const asked: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = String(input)
    asked.push(path)
    if (path === "/api/home") {
      const home = [entry("tiles", "Offline maps"), entry("frost", "Frost alert")]
      const away = [{ ...entry("seed", "Seed order"), workstream: snoozed }]
      return Response.json({ home, away, sessions: [], requests: [] })
    }
    if (path === "/api/sessions") return Response.json({ sessions: [], lastUsed: null })
    // The page's own content is not what this is about.
    return new Promise<Response>(() => {})
  }) as unknown as typeof fetch
  const { render } = await import("solid-js/web")
  const { Desk } = await import("../src/ui/desk/Desk.tsx")
  const container = document.createElement("div")
  document.body.append(container)
  const dispose = render(() => <Desk />, container)
  const row = () => container.querySelector<HTMLAnchorElement>('[data-row="frost"]')
  await until(() => !!row())
  expect(container.textContent).toContain("2 need you.")

  row()?.click()
  await until(() => row()?.getAttribute("aria-current") === "true")
  expect(dom.win.location.pathname).toBe("/w/frost")
  await until(() => asked.includes("/api/workstreams/frost"))
  // Beside a page, the list's links still name Home.
  const away = container.querySelector<HTMLAnchorElement>('.desk-left a[href$="#snoozed"]')
  expect(away?.getAttribute("href")).toBe("/#snoozed")
  // The list was not rebuilt.
  expect(container.querySelector('[data-row="tiles"]')).not.toBeNull()

  const press = () =>
    document.dispatchEvent(
      new dom.win.KeyboardEvent("keydown", { key: "[", bubbles: true }) as unknown as Event,
    )
  press()
  expect(container.querySelector(".desk")?.classList.contains("no-list")).toBe(true)
  press()
  expect(container.querySelector(".desk")?.classList.contains("no-list")).toBe(false)
  dispose()
})
