import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import type { SentSend } from "@threadwrangler/contract"
import type { JSX } from "solid-js"
import { installDom } from "../testing/dom.ts"

// The next prompt runs in a browser: a happy-dom window stands in for it.
let dom: ReturnType<typeof installDom>
let NextPrompt: typeof import("../src/ui/components/NextPrompt.tsx").NextPrompt
let SentCard: typeof import("../src/ui/components/SentCard.tsx").SentCard
let render: typeof import("solid-js/web").render
let dispose: (() => void) | undefined
let container: HTMLElement

beforeAll(async () => {
  dom = installDom()
  NextPrompt = (await import("../src/ui/components/NextPrompt.tsx")).NextPrompt
  SentCard = (await import("../src/ui/components/SentCard.tsx")).SentCard
  render = (await import("solid-js/web")).render
})

afterAll(() => dom.restore())

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.innerHTML = ""
})

function mount(view: () => JSX.Element) {
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(view, container)
}

describe("the next prompt", () => {
  test("names the next thread, its count and first question as a clear action", () => {
    mount(() => (
      <NextPrompt
        next={{ id: "billing", title: "Billing", needs: 2, question: "Which plan?" }}
        pageClear={false}
      />
    ))
    const action = container.querySelector<HTMLAnchorElement>("a")
    expect(action?.getAttribute("href")).toBe("/thread/billing")
    expect(container.textContent).toContain("Next: Billing")
    expect(container.textContent).toContain("Which plan?")
    expect(container.textContent).not.toContain("All clear")
  })

  test("says All clear and offers Back to Home when nothing else needs the user", () => {
    mount(() => <NextPrompt next={null} pageClear />)
    expect(container.textContent).toContain("All clear.")
    const home = container.querySelector<HTMLAnchorElement>('a[href="/"]')
    expect(home?.textContent).toContain("Back to Home")
  })

  test("shows nothing when another thread is clear but this page still has open items", () => {
    mount(() => <NextPrompt next={null} pageClear={false} />)
    expect(container.textContent?.trim()).toBe("")
  })

  test("the Sent card does not carry a next action: the bottom bar owns it", () => {
    const now = new Date().toISOString()
    const sends: SentSend[] = [
      {
        id: "s1",
        at: now,
        state: "sent",
        holdUntil: null,
        sentAt: now,
        ackedAt: null,
        noListener: false,
        items: [],
      },
    ]
    mount(() => (
      <SentCard
        sends={sends}
        blocks={[]}
        phase="waiting"
        retry={{ busy: false, at: null }}
        error={null}
        onRetry={() => {}}
        onEdit={() => {}}
      />
    ))
    expect(container.querySelector('a[href^="/thread/"]')).toBeNull()
  })
})
