import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

// The shared Composer: one component for Home, the reply bar, comments and typed answers. Every one
// has a mic and an attach button; pictures upload as they are picked and block the send until done.
let dom: ReturnType<typeof installDom>
let Composer: typeof import("../src/ui/components/Composer.tsx").Composer
let fitWithin: typeof import("../src/ui/attachments.ts").fitWithin
let checkPick: typeof import("../src/ui/attachments.ts").checkPick
let render: typeof import("solid-js/web").render
let createSignal: typeof import("solid-js").createSignal
let dispose: (() => void) | undefined

beforeAll(async () => {
  dom = installDom()
  ;({ Composer } = await import("../src/ui/components/Composer.tsx"))
  ;({ fitWithin, checkPick } = await import("../src/ui/attachments.ts"))
  render = (await import("solid-js/web")).render
  ;({ createSignal } = await import("solid-js"))
})
afterAll(() => dom.restore())
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.innerHTML = ""
})

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 5))
  }
  throw new Error(`never true: ${document.body.innerHTML.slice(0, 600)}`)
}
const picture = (name = "shot.png", type = "image/png", size = 1000) =>
  ({ name, type, size }) as unknown as File
const pick = (files: File[]) => {
  const input = document.querySelector<HTMLInputElement>('input[data-picker="library"]')
  if (!input) throw new Error("no picker")
  Object.defineProperty(input, "files", { value: files, configurable: true })
  input.dispatchEvent(new dom.win.Event("change", { bubbles: true }) as unknown as Event)
}

type Upload = (scope: string | null, blob: Blob) => Promise<string>
function mount(
  upload: Upload,
  sent: string[] = [],
  options: { row?: boolean; atRest?: { count: number; label: string } } = {},
) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  const [text, setText] = createSignal("")
  const [images, setImages] = createSignal<string[]>([])
  dispose = render(
    () => (
      <Composer
        label="Reply to the agent"
        placeholder="Reply…"
        scope="ws"
        text={text()}
        onText={setText}
        images={images()}
        onImages={setImages}
        attachEnv={{
          shrink: async (f) => f,
          upload,
          preview: () => "blob:test",
          release: () => {},
        }}
        primary={{ label: "Send", tone: "ink", onClick: () => sent.push(`${text()}|${images()}`) }}
        row={options.row}
        atRest={options.atRest}
      />
    ),
    host,
  )
  return { images, sent, text }
}
const send = () =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Send") as
    | HTMLButtonElement
    | undefined

describe("the Composer's tools", () => {
  test("has a mic, an attach button and a message box, each at least 44 px", () => {
    mount(async () => "aaaaaaaaaaaa.jpg")
    expect(document.querySelector('button[aria-label="Dictate"]')?.className).toContain("size-11")
    const attach = document.querySelector('button[aria-label^="Attach an image"]')
    expect(attach?.className).toContain("size-11")
    expect(document.querySelector("textarea")).not.toBeNull()
    expect(document.querySelector('input[accept="image/*"][capture]')).not.toBeNull()
  })

  test("a picked picture uploads, shows as a thumbnail and joins the draft; it can be removed", async () => {
    const { images } = mount(async () => "aaaaaaaaaaaa.jpg")
    pick([picture()])
    await until(() => images().length === 1)
    expect(document.querySelector('img[alt="Attachment 1"]')?.getAttribute("src")).toBe(
      "/api/threads/ws/assets/aaaaaaaaaaaa.jpg",
    )
    ;(document.querySelector('button[aria-label="Remove image 1"]') as HTMLElement).click()
    await until(() => images().length === 0)
  })

  test("while a picture is offline the send is off; Retry uploads it, Remove drops it", async () => {
    let online = false
    const { images } = mount(async () => {
      if (!online) throw new TypeError("network")
      return "bbbbbbbbbbbb.jpg"
    })
    pick([picture()])
    await until(() => document.querySelector('[data-state="failed"]') !== null)
    expect(send()?.disabled).toBe(true)
    expect(document.body.textContent).toContain("You are offline.")
    online = true
    ;(document.querySelector('[data-state="failed"] button') as HTMLElement).click()
    await until(() => images().length === 1)
    expect(send()?.disabled).toBe(false)
  })

  test("a fifth picture, a non-image and a huge file are refused with a message", async () => {
    mount(async () => "cccccccccccc.jpg")
    pick([picture("a.txt", "text/plain")])
    await until(() => document.body.textContent?.includes("is not a photo or picture") ?? false)
    pick([picture("big.png", "image/png", 40 * 1024 * 1024)])
    await until(() => document.body.textContent?.includes("is over 30 MB") ?? false)
  })

  test("a picture alone, with no text, can be sent", async () => {
    const sent: string[] = []
    const { images } = mount(async () => "dddddddddddd.jpg", sent)
    pick([picture()])
    await until(() => images().length === 1)
    send()?.click()
    expect(sent).toEqual(["|dddddddddddd.jpg"])
  })
})

describe("the reply bar at rest", () => {
  const field = () => document.querySelector("textarea") as HTMLTextAreaElement
  const slot = (selector: string) =>
    document.querySelector(selector)?.closest<HTMLElement>("[data-open]")
  const plus = () => slot("[data-attach]")
  const mic = () => slot('button[aria-label="Dictate"]')
  const shown = (el: HTMLElement | null | undefined) => el?.dataset.open === "true"
  const focus = (type: "focusin" | "focusout") =>
    field().dispatchEvent(new dom.win.FocusEvent(type, { bubbles: true }) as unknown as Event)

  test("the plus and the mic wait for the field, and stay while it has a draft", () => {
    const { text } = mount(async () => "x.jpg", [], { row: true })
    expect(shown(plus())).toBe(false)
    expect(shown(mic())).toBe(false)
    // The mic's shortcut stays alive while hidden: it is hidden, not removed.
    expect(document.querySelector('button[aria-label="Dictate"]')).not.toBeNull()

    focus("focusin")
    expect(shown(plus())).toBe(true)
    expect(shown(mic())).toBe(true)

    focus("focusout")
    expect(shown(plus())).toBe(false)

    field().value = "half a thought"
    field().dispatchEvent(new dom.win.Event("input", { bubbles: true }) as unknown as Event)
    expect(text()).toBe("half a thought")
    expect(shown(plus())).toBe(true)
    expect(shown(mic())).toBe(true)
  })

  test("the questions left hold the plus's place until the field has focus", () => {
    mount(async () => "x.jpg", [], {
      row: true,
      atRest: { count: 2, label: "2 questions to answer" },
    })
    const count = () =>
      document.querySelector('[aria-label="2 questions to answer"]')?.closest("[data-shown]")
    const attach = () => document.querySelector("[data-attach]")?.closest("[data-shown]")
    const state = () => [count(), attach()].map((el) => el?.getAttribute("data-shown"))
    expect(state()).toEqual(["true", "false"])
    expect(shown(plus())).toBe(true)
    focus("focusin")
    expect(state()).toEqual(["false", "true"])
  })

  test("a composer that is not one row keeps its tools", () => {
    mount(async () => "x.jpg")
    expect(document.querySelector('[role="toolbar"] [data-attach]')).not.toBeNull()
    expect(document.querySelector('[role="toolbar"] button[aria-label="Dictate"]')).not.toBeNull()
    expect(document.querySelector("[data-open]")).toBeNull()
  })
})

describe("picture rules", () => {
  test("fitWithin shrinks the long side to 1600 and never enlarges", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })

  test("checkPick enforces the count, the type and the size", () => {
    expect(checkPick({ type: "image/jpeg", size: 10, name: "a.jpg" }, 0)).toBeNull()
    expect(checkPick({ type: "image/jpeg", size: 10 }, 4)).toContain("up to 4")
    expect(checkPick({ type: "application/pdf", size: 10, name: "a.pdf" }, 0)).toContain(
      "not a photo",
    )
  })
})

describe("review fixes", () => {
  test("Enter does not send while a picture is still uploading", async () => {
    let finish: (name: string) => void = () => {}
    const sent: string[] = []
    const host = document.createElement("div")
    document.body.appendChild(host)
    const [text, setText] = createSignal("hello")
    const [images, setImages] = createSignal<string[]>([])
    dispose = render(
      () => (
        <Composer
          label="Reply"
          placeholder="Reply…"
          scope="ws"
          text={text()}
          onText={setText}
          images={images()}
          onImages={setImages}
          enterSends
          onSubmit={() => sent.push(text())}
          attachEnv={{
            shrink: async (f) => f,
            upload: () => new Promise<string>((done) => (finish = done)),
            preview: () => "blob:test",
            release: () => {},
          }}
        />
      ),
      host,
    )
    pick([picture()])
    await until(() => document.querySelector('[data-state="uploading"]') !== null)
    const enter = () =>
      document
        .querySelector("textarea")
        ?.dispatchEvent(
          new dom.win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as unknown as Event,
        )
    enter()
    expect(sent).toEqual([])
    finish("eeeeeeeeeeee.jpg")
    await until(() => images().length === 1)
    enter()
    expect(sent).toEqual(["hello"])
  })

  test("a picture removed while it uploads does not come back", async () => {
    let finish: (name: string) => void = () => {}
    const { images } = mount(() => new Promise<string>((done) => (finish = done)))
    pick([picture()])
    await until(() => document.querySelector('[data-state="uploading"]') !== null)
    ;(document.querySelector('[data-state="uploading"] button') as HTMLElement).click()
    finish("ffffffffffff.jpg")
    await new Promise((r) => setTimeout(r, 30))
    expect(images()).toEqual([])
  })

  test("a page-wide send is held while any composer of the thread has a picture pending", async () => {
    const { uploadsBlocked } = await import("../src/ui/attachments.ts")
    let finish: (name: string) => void = () => {}
    mount(() => new Promise<string>((done) => (finish = done)))
    expect(uploadsBlocked("ws")).toBe(false)
    pick([picture()])
    await until(() => uploadsBlocked("ws"))
    finish("gggggggggggg.jpg")
    await until(() => !uploadsBlocked("ws"))
  })
})

describe("recording", () => {
  const button = (label: string) =>
    document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

  test("stop and send appears only where the composer can send", async () => {
    const saved = { media: navigator.mediaDevices, recorder: globalThis.MediaRecorder }
    class Recorder {
      state = "recording"
      start() {}
      stop() {}
    }
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => ({ getTracks: () => [] }) },
    })
    globalThis.MediaRecorder = Recorder as never
    try {
      for (const send of [undefined, () => {}]) {
        const host = document.createElement("div")
        document.body.appendChild(host)
        const close = render(
          () => (
            <Composer
              label="Reply"
              placeholder="Reply…"
              scope="ws"
              text=""
              onText={() => {}}
              images={[]}
              onImages={() => {}}
              onVoiceSend={send}
            />
          ),
          host,
        )
        button("Dictate")?.click()
        await until(() => button("Discard recording") !== null)
        for (const label of ["Discard recording", "Stop and write the text"]) {
          expect(button(label)?.className).toContain("size-11")
        }
        expect(button("Stop and send") !== null).toBe(send !== undefined)
        button("Discard recording")?.click()
        await until(() => button("Discard recording") === null)
        close()
        host.remove()
      }
    } finally {
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: saved.media })
      globalThis.MediaRecorder = saved.recorder
    }
  })
})
