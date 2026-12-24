import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { installDom } from "../testing/dom.ts"

// The code block's tools, as a reader uses them: wrap, copy, the terminal frame and full size.
let dom: ReturnType<typeof installDom>
beforeAll(() => {
  dom = installDom("http://hub.test/thread/ws")
})
afterAll(() => dom.restore())

const fence = (lang: string, body: string) => `\`\`\`${lang}\n${body}\n\`\`\``

async function draw(mdx: string) {
  const { Blocks } = await import("../src/ui/render/Tree.tsx")
  const { render } = await import("solid-js/web")
  const box = document.createElement("div")
  document.body.appendChild(box)
  const { tree } = describeBlock("b", mdx)
  const ctx = { thread: "ws", block: { id: "b" }, actions: {}, assetUrl: (n: string) => n }
  render(() => <Blocks node={tree} ctx={ctx as never} />, box)
  return box
}

const button = (box: ParentNode, label: string) =>
  box.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) as HTMLButtonElement

// Stands in for the browser: a clipboard that records, or none at all as on plain http.
function clipboard(write: ((text: string) => Promise<void>) | undefined, command = false) {
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: write ? { writeText: write } : undefined,
  })
  ;(document as unknown as { execCommand: () => boolean }).execCommand = () => command
}

async function copied(box: ParentNode, label = "Copy") {
  button(box, label).click()
  await new Promise((r) => setTimeout(r, 0))
  return button(box, label).getAttribute("data-tip")
}

describe("wrap", () => {
  test("prose and shell wrap from the start, code does not, and the button toggles it", async () => {
    for (const lang of ["md", "txt", "sh"]) {
      const box = await draw(fence(lang, "a long line"))
      expect(box.querySelector("figure")?.hasAttribute("data-wrap")).toBe(true)
    }
    const box = await draw(fence("ts", "const a = 1"))
    const wrapped = () => box.querySelector("figure")?.hasAttribute("data-wrap")
    expect(wrapped()).toBe(false)
    button(box, "Wrap lines").click()
    expect(wrapped()).toBe(true)
    expect(button(box, "Wrap lines").getAttribute("aria-pressed")).toBe("true")
  })
})

describe("copy", () => {
  test("says Copied only when something was copied", async () => {
    const got: string[] = []
    const box = await draw(fence("ts", "one\ntwo"))
    clipboard(async (t) => void got.push(t))
    expect(await copied(box)).toBe("Copied")
    expect(got).toEqual(["one\ntwo"])

    clipboard(undefined, false)
    expect(await copied(box)).toBe("Copy failed")
    expect(box.querySelector("[aria-live]")?.textContent).toBe("Copy failed")

    clipboard(() => Promise.reject(new Error("denied")), true)
    expect(await copied(box)).toBe("Copied")
  })
})

describe("terminal", () => {
  const kinds = (box: ParentNode) =>
    [...box.querySelectorAll(".code-row")].map((r) => r.getAttribute("data-kind"))
  const take = async (lang: string, body: string) => {
    let got = ""
    clipboard(async (t) => {
      got = t
    })
    const box = await draw(fence(lang, body))
    await copied(box, "Copy commands")
    return { box, got }
  }

  test("a script prompts each command, not its continuations or comments", async () => {
    const body = [
      "# build",
      "docker run --rm \\",
      '  -e NAME="demo" image',
      "for f in *.log; do",
      '  echo "$f"',
      "done",
      "cat <<EOF",
      "$ not a prompt",
      "EOF",
      "ls |",
      "  wc -l",
    ].join("\n")
    const { box, got } = await take("bash", body)
    expect(kinds(box)).toEqual("comment cmd cont cmd cont cont cmd cont cont cmd cont".split(" "))
    expect(got).toBe(body.replace("# build\n", ""))
  })

  test("a console copy takes the commands, without prompts or output", async () => {
    const body = "# list\n$ ls \\\n> -a\n.  ..\ndemo@box:~$ echo 'hi'\nhi"
    const { box, got } = await take("console", body)
    expect(kinds(box)).toEqual(["comment", "cmd", "cont", "out", "cmd", "out"])
    expect(got).toBe("ls \\\n-a\necho 'hi'")
    const shown = [...box.querySelectorAll(".code-t")].map((e) => e.textContent)
    expect(shown[1]).toBe("ls \\")
    expect(shown[4]).toBe("echo 'hi'")
  })

  test("a console here-document loses its continuation prompts and ends", async () => {
    const { got } = await take("console", "$ cat <<EOF\n> hello\n>\n> EOF\nhello\n$ pwd")
    expect(got).toBe("cat <<EOF\nhello\n\nEOF\npwd")
  })

  test("a quoted or commented << opens no here-document", async () => {
    const { got } = await take("console", '$ echo "<<EOF"\n<<EOF\n$ ls # <<EOF\nfile\n$ pwd')
    expect(got).toBe('echo "<<EOF"\nls # <<EOF\npwd')
  })

  test("a typed transcript in an sh fence is read the same way", async () => {
    const { got } = await take("sh", "$ pwd\n/srv/demo")
    expect(got).toBe("pwd")
  })
})

describe("diff", () => {
  test("a ```diff fence and its tools are icon buttons with names", async () => {
    const box = await draw(fence("diff", "--- a/n.md\n+++ b/n.md\n@@ -1 +1 @@\n-a\n+b"))
    expect(box.querySelector("figure")?.hasAttribute("data-wrap")).toBe(true)
    for (const name of ["Fold all", "Copy patch", "Expand", "Wrap lines"]) {
      expect(button(box, name)).toBeTruthy()
    }
    button(box, "Fold all").click()
    expect(box.querySelector(".diff-row")).toBeNull()
  })
})

describe("full size", () => {
  test("a picture opens over the page and Escape closes it", async () => {
    const box = await draw(
      fence("svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>'),
    )
    button(box, "View full size").click()
    const dialog = () => document.querySelector("dialog.zoom")
    expect(dialog()?.querySelector("img")?.getAttribute("src")).toStartWith("data:image/svg")
    button(document, "Zoom in").click()
    expect(dialog()?.hasAttribute("data-big")).toBe(true)
    const win = window as unknown as { KeyboardEvent: typeof KeyboardEvent }
    document.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape" }))
    expect(dialog()).toBeNull()
  })
})
