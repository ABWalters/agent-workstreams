import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

const { win, restore } = installDom()

let SessionFilter: typeof import("../src/ui/SessionFilter.tsx").SessionFilter
let render: typeof import("solid-js/web").render
let createSignal: typeof import("solid-js").createSignal
let dispose = () => {}

beforeAll(async () => {
  SessionFilter = (await import("../src/ui/SessionFilter.tsx")).SessionFilter
  render = (await import("solid-js/web")).render
  createSignal = (await import("solid-js")).createSignal
})
afterEach(() => {
  dispose()
  win.document.body.innerHTML = ""
})
afterAll(() => restore())

const session = (id: string, title: string) => ({
  id,
  title,
  directory: `/home/user/dev/${id}`,
  workstreamCount: 2,
  needsYouCount: 1,
})

function show(start: string[]) {
  const host = win.document.createElement("div")
  win.document.body.appendChild(host)
  const [selected, setSelected] = createSignal(start)
  dispose = render(
    () => (
      <SessionFilter
        sessions={[session("trail", "Trail notes"), session("choir", "Choir site")]}
        selected={selected()}
        onChange={setSelected}
        count={4}
      />
    ),
    host as unknown as HTMLElement,
  )
  return { host, selected }
}

const button = () =>
  win.document.querySelector('button[aria-label^="Filter by session"]') as unknown as HTMLElement

describe("session filter button and names line", () => {
  test("names the chosen sessions, counting the ones no longer listed", () => {
    const { host } = show(["trail", "gone"])
    expect(button().getAttribute("aria-label")).toBe("Filter by session, 2 sessions chosen")
    expect(host.textContent).toContain("Trail notes, 1 session no longer listed")
  })

  test("ticks apply at once, Escape closes and returns focus, Clear removes all", () => {
    const { host, selected } = show([])
    expect(host.textContent).not.toContain("Clear")
    button().click()
    const box = win.document.querySelector('input[type="checkbox"]') as unknown as HTMLInputElement
    box.click()
    expect(selected()).toEqual(["trail"])
    win.document.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape" }))
    expect(win.document.querySelector('[role="dialog"]')).toBeNull()
    expect(win.document.activeElement).toBe(button() as never)
    const clear = [...win.document.querySelectorAll("button")].find(
      (b) => b.textContent === "Clear",
    )
    ;(clear as unknown as HTMLElement).click()
    expect(selected()).toEqual([])
  })
})
