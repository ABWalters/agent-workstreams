import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test"
import { installDom } from "../testing/dom.ts"
import { tempHub } from "./support.ts"

// The page's change marks, against a real hub behind a mocked fetch.
let dom: ReturnType<typeof installDom>
let Page: typeof import("../src/ui/Page.tsx").Page
let render: typeof import("solid-js/web").render
let realCustomEvent: typeof CustomEvent
const realFrame = globalThis.requestAnimationFrame
const realFetch = globalThis.fetch

beforeAll(async () => {
  dom = installDom("http://hub.test/thread/fair")
  realCustomEvent = globalThis.CustomEvent
  Object.assign(globalThis, {
    CustomEvent: dom.win.CustomEvent,
    // The page gathers its re-reads into one frame.
    requestAnimationFrame: (run: () => void) => setTimeout(run, 0),
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  Object.assign(dom.win.HTMLElement.prototype, { scrollIntoView() {} })
  Object.assign(dom.win, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  })
  Page = (await import("../src/ui/Page.tsx")).Page
  render = (await import("solid-js/web")).render
})
afterAll(() => {
  Object.assign(globalThis, { CustomEvent: realCustomEvent, requestAnimationFrame: realFrame })
  dom.restore()
})

let cleanup = () => {}
afterEach(() => {
  cleanup()
  globalThis.fetch = realFetch
  dom.win.document.body.innerHTML = ""
})

const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 2))
}
const doc = () => dom.win.document as unknown as Document
const text = () => doc().body.textContent ?? ""
const button = (label: string) =>
  [...doc().querySelectorAll("button")].find((b) => b.textContent?.trim() === label)
const click = async (label: string) => {
  button(label)?.dispatchEvent(new dom.win.MouseEvent("click", { bubbles: true }) as never)
  await settle()
}

let refuseReads = false

function fair() {
  refuseReads = false
  const fixture = tempHub()
  const { hub } = fixture
  hub.create({ title: "Fair", owner: null })
  hub.putBlock("fair", "hours", "Gates open at nine on Saturday.")
  hub.putBlock("fair", "parking", "## Parking\n\nUp to forty cars.")
  globalThis.fetch = mock(async (url: string, init?: RequestInit) => {
    const path = String(url)
    if (path === "/api/home") return Response.json(await hub.home())
    if (path === "/api/threads/fair/reads") {
      if (refuseReads) return new Response(null, { status: 503 })
      hub.markRead("fair", JSON.parse(String(init?.body)))
      return new Response(null, { status: 204 })
    }
    return Response.json(hub.view("fair"))
  }) as unknown as typeof fetch
  let dispose = () => {}
  const open = async () => {
    dispose()
    doc().body.innerHTML = ""
    const host = doc().createElement("div")
    doc().body.appendChild(host)
    dispose = render(() => <Page id="fair" />, host as unknown as HTMLElement)
    await settle()
  }
  cleanup = () => {
    dispose()
    fixture.cleanup()
  }
  return {
    hub,
    open,
    refuse: () => {
      refuseReads = true
    },
  }
}

describe("changes on the page", () => {
  test("a first visit shows one New page badge and no block marks", async () => {
    const { hub, open } = fair()
    await open()
    expect(text()).toContain("New page")
    expect(doc().querySelector(".change-bar")).toBeNull()
    expect(hub.view("fair").changes.opened).toBe(true)
    await open()
    expect(text()).not.toContain("New page")
  })

  test("changes are marked, shown in place, read all at once and marked unread again", async () => {
    const { hub, open } = fair()
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "hours", "Gates open at ten on Saturday.")
    hub.removeBlock("fair", "parking")
    await open()

    expect(text()).toContain("Updated")
    expect(text()).toContain("Removed")
    expect(text()).toContain("2 changes")
    await click("Show changes")
    expect(doc().querySelector("del")?.textContent).toBe("nine")
    expect(doc().querySelector("ins")?.textContent).toBe("ten")

    await click("2 changes")
    await click("Mark all read")
    expect(text()).toContain("All read")
    expect(hub.list()[0]?.changes).toEqual({ opened: true, fresh: 0, updated: 0 })

    await click("Mark unread")
    expect(hub.list()[0]?.changes.updated).toBe(1)
    expect(text()).toContain("1 change")
  })

  test("neighbours removed together share one line that opens, reads and unreads as one", async () => {
    const { hub, open } = fair()
    hub.putBlock("fair", "quiet", "## Quiet hour\n\nNo loudspeaker.")
    hub.putBlock("fair", "stalls", "Six stalls.")
    hub.markRead("fair", { action: "open" })
    hub.removeBlock("fair", "parking")
    hub.removeBlock("fair", "quiet")
    await open()

    expect(doc().querySelectorAll("[data-change~=parking]")).toHaveLength(1)
    expect(doc().querySelector("[data-change~=parking]")?.getAttribute("data-change")).toContain(
      "quiet",
    )
    expect(text()).toContain("2 removedParking, Quiet hour")
    expect(text()).not.toContain("Up to forty cars.")

    await click("2 removedParking, Quiet hour")
    await click("Parking")
    expect(text()).toContain("Up to forty cars.")
    expect(text()).not.toContain("No loudspeaker.")

    await click("2 changes")
    await click("Mark all read")
    // The page re-reads after a write; the opened line must stay open.
    hub.putBlock("fair", "stalls", "Seven stalls.")
    doc().dispatchEvent(new dom.win.Event("visibilitychange") as never)
    await settle()
    expect(text()).toContain("Seven stalls.")
    expect(text()).toContain("Up to forty cars.")
    await click("Mark unread")
    const removed = hub.view("fair").changes.entries.filter((e) => e.kind === "removed")
    expect(removed.map((e) => e.read)).toEqual([false, false])
  })

  test("a name in the changes list opens the shared line", async () => {
    const { hub, open } = fair()
    hub.putBlock("fair", "quiet", "## Quiet hour\n\nNo loudspeaker.")
    hub.markRead("fair", { action: "open" })
    hub.removeBlock("fair", "parking")
    hub.removeBlock("fair", "quiet")
    await open()

    await click("2 changes")
    await click("Quiet hour")
    expect(doc().querySelector("[data-removed=quiet]")).not.toBeNull()
  })

  test("removals in separate places keep separate lines", async () => {
    const { hub, open } = fair()
    hub.putBlock("fair", "stalls", "Six stalls.")
    hub.putBlock("fair", "quiet", "## Quiet hour\n\nNo loudspeaker.")
    hub.markRead("fair", { action: "open" })
    hub.removeBlock("fair", "parking")
    hub.removeBlock("fair", "quiet")
    await open()

    expect(doc().querySelectorAll(".removed")).toHaveLength(2)
    await click("Show")
    expect(text()).toContain("Up to forty cars.")
  })

  test("a read the hub did not take stays unread", async () => {
    const { hub, open, refuse } = fair()
    await open()
    hub.putBlock("fair", "hours", "Gates open at ten on Saturday.")
    await open()
    refuse()
    await click("Mark all read")
    await settle()
    expect(text()).not.toContain("All read")
  })

  test("after leaving, a read change keeps only its bar and the removed line is gone", async () => {
    const { hub, open } = fair()
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "hours", "Gates open at ten on Saturday.")
    hub.removeBlock("fair", "parking")
    hub.markRead("fair", { action: "all" })
    await open()

    expect(doc().querySelectorAll(".change-bar.change-read")).toHaveLength(1)
    expect(doc().querySelector(".change-badge")).toBeNull()
    expect(text()).not.toContain("Removed")
  })
})
