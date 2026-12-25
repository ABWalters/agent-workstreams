import { afterAll, beforeAll, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"
import { tempHub } from "./support.ts"

let dom: ReturnType<typeof installDom>
const realFetch = globalThis.fetch
const realEvent = globalThis.CustomEvent
beforeAll(() => {
  dom = installDom()
  // A jump to a block raises one, which the window must accept.
  globalThis.CustomEvent = dom.win.CustomEvent as unknown as typeof CustomEvent
})
afterAll(() => {
  globalThis.fetch = realFetch
  globalThis.CustomEvent = realEvent
  dom.restore()
})

const entry = (id: string, title: string) => ({
  thread: { id, title, state: "waiting", summary: "", owner: "ses_a", updatedAt: "" },
  turn: { turn: "you", since: null },
  needsYou: 1,
  latestNote: null,
  question: null,
  changes: { opened: true, fresh: 0, updated: 0 },
  sent: null,
  stale: null,
  nudge: null,
})

const snoozed = { ...entry("seed", "Seed order").thread, snoozed: { at: "", open: [] } }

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
      const away = [{ ...entry("seed", "Seed order"), thread: snoozed }]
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
  expect(dom.win.location.pathname).toBe("/thread/frost")
  await until(() => asked.includes("/api/threads/frost"))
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

test("triage by keyboard: J and K, a number, and Ctrl+Enter sends and opens the next", async () => {
  const { hub, woken, cleanup } = tempHub()
  for (const [id, title] of [
    ["frost", "Frost alert"],
    ["tiles", "Offline maps"],
  ] as const) {
    hub.create({ id, title, owner: "ses_a" })
    hub.putBlock(
      id,
      "q",
      '<Ask question="Which one?"><Option id="a">The first</Option><Option id="b">The second</Option></Ask>',
    )
  }
  const sent: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path === "/api/home") return Response.json(await hub.home())
    if (path === "/api/sessions") return Response.json({ sessions: [], lastUsed: null })
    const [, , kind, id = "", action] = path.split("/")
    if (kind === "threads" && action === "batches" && init?.method === "POST") {
      const batch = hub.submitBatch(id, JSON.parse(String(init.body)).items)
      sent.push(id)
      return Response.json(
        { batch: batch.id, holdUntil: batch.holdUntil, holdMs: 5000 },
        { status: 201 },
      )
    }
    if (!action && !init?.method) return Response.json(hub.view(id))
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  dom.win.history.pushState(null, "", "/")
  const { render } = await import("solid-js/web")
  const { Desk } = await import("../src/ui/desk/Desk.tsx")
  const container = document.createElement("div")
  document.body.append(container)
  const dispose = render(() => <Desk />, container)
  const press = (key: string, more: object = {}) =>
    (document.activeElement ?? document.body).dispatchEvent(
      new dom.win.KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...more,
      }) as unknown as Event,
    )
  await until(() => container.querySelectorAll("[data-row]").length === 2)

  press("j")
  const first = (document.activeElement as HTMLElement).dataset.row ?? ""
  press("Enter")
  ;(document.activeElement as HTMLElement).click()
  await until(() => !!container.querySelector("#block-q [role=radio]"))
  ;(document.activeElement as HTMLElement)?.blur()
  press("1")
  await until(
    () => container.querySelector("#block-q [role=radio]")?.getAttribute("aria-checked") === "true",
  )
  press("Enter", { ctrlKey: true })
  await until(() => sent.length === 1)
  expect(sent).toEqual([first])
  const other = first === "frost" ? "tiles" : "frost"
  await until(() => dom.win.location.pathname === `/thread/${other}`)
  // The send's own snackbar came along, with Undo.
  await until(() => /Sent to (Offline maps|Frost alert)/.test(document.body.textContent ?? ""))
  dispose()
  expect(woken).toHaveLength(0)
  cleanup()
})
