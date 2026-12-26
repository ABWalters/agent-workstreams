import { afterAll, beforeAll, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
beforeAll(() => {
  dom = installDom()
})
afterAll(() => dom.restore())

test("typing a reply keeps the same Send button and does not replay its entrance", async () => {
  const { createMemo } = await import("solid-js")
  const { render } = await import("solid-js/web")
  const { composerModel } = await import("@threadwrangler/core")
  const { Dock } = await import("../src/ui/Dock.tsx")
  const { createDrafts } = await import("../src/ui/drafts.ts")
  const drafts = createDrafts("dock", null)
  let replays = 0
  const proto = dom.win.HTMLElement.prototype as unknown as { animate: () => void }
  proto.animate = () => replays++
  const container = document.createElement("div")
  document.body.append(container)
  const dispose = render(() => {
    // As on the page: a new state object for every change to the drafts.
    const model = createMemo(() =>
      composerModel({
        open: 0,
        counts: drafts.counts(),
        finished: false,
        failed: false,
        sent: false,
        next: null,
        clear: true,
      }),
    )
    return (
      <Dock
        drafts={drafts}
        sending={false}
        model={model()}
        next={null}
        clear
        onAnswer={() => {}}
        onSend={() => {}}
      />
    )
  }, container)
  const field = container.querySelector("textarea") as HTMLTextAreaElement
  const type = (value: string) => {
    field.value = value
    field.dispatchEvent(new dom.win.Event("input", { bubbles: true }) as unknown as Event)
  }
  const go = () => container.querySelector("[data-slot=go]")

  type("a")
  const send = go()
  // A message alone is a round arrow; the words are for a screen reader.
  expect(send?.textContent).toBe("")
  expect(send?.getAttribute("aria-label")).toBe("Send your reply")
  // Becoming Send is a change of action: it plays once.
  expect(replays).toBe(1)
  type("ab")
  type("abc")
  expect(go()).toBe(send)
  expect(replays).toBe(1)
  dispose()
})
