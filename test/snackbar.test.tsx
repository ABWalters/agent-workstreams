import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

// The one snackbar, in a happy-dom window: where it sits, what it shows and how it leaves.
let dom: ReturnType<typeof installDom>
let bottomFor: typeof import("../src/ui/components/Snackbar.tsx").bottomFor
let Snackbar: typeof import("../src/ui/components/Snackbar.tsx").Snackbar
let snack: typeof import("../src/ui/snackbar.ts")
let render: typeof import("solid-js/web").render

beforeAll(async () => {
  dom = installDom("http://hub.test/thread/ws")
  ;({ bottomFor, Snackbar } = await import("../src/ui/components/Snackbar.tsx"))
  snack = await import("../src/ui/snackbar.ts")
  render = (await import("solid-js/web")).render
})
afterAll(() => dom.restore())

const tick = () => new Promise((done) => setTimeout(done, 0))

describe("where the snackbar sits", () => {
  test("it lifts just above the composer's top edge", () => {
    expect(bottomFor(600, 800)).toBe("212px")
  })

  test("a composer that grows or the keyboard that lifts it raises the snackbar with it", () => {
    expect(bottomFor(400, 800)).toBe("412px")
  })

  test("it never drops below the edge inset when the composer is at the very bottom", () => {
    expect(bottomFor(790, 800)).toBe("24px")
  })

  test("with no composer it sits at the edge, clear of the home indicator and the keyboard", () => {
    const css = bottomFor(undefined, 800)
    expect(css).toContain("24px")
    expect(css).toContain("env(safe-area-inset-bottom")
    expect(css).toContain("var(--kb")
  })
})

describe("what the snackbar shows", () => {
  test("it announces the head notice politely, runs its action and leaves", async () => {
    snack.clearNotices()
    let ran = 0
    snack.notify({ text: "Dropped 2 drafts", action: { label: "Undo", run: () => ran++ } })
    const host = document.createElement("div")
    document.body.appendChild(host)
    const dispose = render(() => <Snackbar />, host)
    await tick()

    const status = document.querySelector("[role=status]")
    expect(status?.getAttribute("aria-live")).toBe("polite")
    expect(status?.textContent).toContain("Dropped 2 drafts")

    const button = [...(status?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent === "Undo",
    )
    button?.click()
    await tick()
    expect(ran).toBe(1)
    expect(snack.current()).toBeNull()
    dispose()
  })

  test("Escape dismisses the head notice", async () => {
    snack.clearNotices()
    snack.notify({ text: "Held" })
    const host = document.createElement("div")
    document.body.appendChild(host)
    const dispose = render(() => <Snackbar />, host)
    await tick()
    document.dispatchEvent(
      new dom.win.KeyboardEvent("keydown", { key: "Escape" }) as unknown as Event,
    )
    await tick()
    expect(snack.current()).toBeNull()
    dispose()
  })
})

describe("Undo notices", () => {
  test("a new one takes the place of the one on screen; other notices still wait", () => {
    snack.clearNotices()
    snack.notify({ text: "Archived", undo: true })
    snack.notify({ text: "Held" })
    snack.notify({ text: "Snoozed", undo: true })
    expect(snack.current()?.text).toBe("Snoozed")
    snack.dismiss(snack.current()?.id ?? 0)
    expect(snack.current()?.text).toBe("Held")
    snack.clearNotices()
  })
})
