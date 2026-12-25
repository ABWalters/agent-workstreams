import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { installDom } from "../testing/dom.ts"

const { win, restore } = installDom("http://hub.test/thread/ws")

let Blocks: typeof import("../src/ui/render/Tree.tsx").Blocks
let render: typeof import("solid-js/web").render
let dispose = () => {}

beforeAll(async () => {
  Blocks = (await import("../src/ui/render/Tree.tsx")).Blocks
  render = (await import("solid-js/web")).render
})
afterEach(() => {
  dispose()
  win.document.body.innerHTML = ""
})
afterAll(restore)

const rule = (n: number) =>
  `Rule: R${n}\n  Scenario: S${n}\n    Given a thing\n    Then outcome ${n}`
const show = (rules: number) => {
  const source = Array.from({ length: rules }, (_, i) => rule(i + 1)).join("\n")
  const tree = describeBlock("b", `\`\`\`gherkin\n${source}\n\`\`\``).tree
  const host = win.document.createElement("div")
  win.document.body.append(host)
  const ctx = { thread: "ws", block: { id: "b" }, actions: {}, assetUrl: (n: string) => n }
  dispose = render(() => <Blocks node={tree} ctx={ctx as never} />, host as never)
  return host
}
const button = (host: ReturnType<typeof show>, text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) as never as {
    click(): void
    getAttribute(name: string): string | null
  }
const hidden = (host: ReturnType<typeof show>) => host.querySelectorAll(".req-steps[hidden]").length

describe("requirements on the page", () => {
  test("a short spec shows every step", () => {
    const host = show(2)
    expect(host.textContent).toContain("Given a thing")
    expect(host.querySelectorAll("button").length).toBe(0)
  })

  test("a long spec folds to name and outcome, and opens one or all", () => {
    const host = show(3)
    expect(host.textContent).toContain("3 rules, 3 scenarios")
    expect(host.textContent).toContain("Outcome 2")
    expect(hidden(host)).toBe(3)
    button(host, "S2").click()
    expect(hidden(host)).toBe(2)
    expect(host.textContent).not.toContain("Outcome 2")
    button(host, "Open all").click()
    expect(hidden(host)).toBe(0)
    button(host, "Close all").click()
    expect(hidden(host)).toBe(3)
  })
})
