import { afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test"
import { Window } from "happy-dom"

// The viewer runs in a browser: a happy-dom window stands in for it, and fetch is mocked to the
// hub's routes. Every test starts with no drafts in memory or in storage.
const win = new Window({ url: "http://hub.test/thread/ws" })
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Node: win.Node,
  localStorage: win.localStorage,
  HTMLHeadElement: win.HTMLHeadElement,
  location: win.location,
})
// No live reload in tests: onChange is a no-op without EventSource.
Object.assign(globalThis, { EventSource: undefined })
// happy-dom has no IntersectionObserver; blocks that are marked unseen observe it. Nothing is seen here.
Object.assign(globalThis, {
  IntersectionObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

let Page: typeof import("../src/ui/Page.tsx").Page
let AskBlock: typeof import("../src/ui/components/Ask.tsx").AskBlock
let pageActions: typeof import("../src/ui/actions.ts").pageActions
let createDrafts: typeof import("../src/ui/drafts.ts").createDrafts
let draftsFor: typeof import("../src/ui/drafts.ts").draftsFor
let forgetDrafts: typeof import("../src/ui/drafts.ts").forgetDrafts
let render: typeof import("solid-js/web").render
let forgetSends: typeof import("../src/ui/sends.ts").forgetSends
let clearNotices: typeof import("../src/ui/snackbar.ts").clearNotices

beforeAll(async () => {
  Page = (await import("../src/ui/Page.tsx")).Page
  forgetSends = (await import("../src/ui/sends.ts")).forgetSends
  pageActions = (await import("../src/ui/actions.ts")).pageActions
  AskBlock = (await import("../src/ui/components/Ask.tsx")).AskBlock
  ;({ createDrafts, draftsFor, forgetDrafts } = await import("../src/ui/drafts.ts"))
  render = (await import("solid-js/web")).render
  clearNotices = (await import("../src/ui/snackbar.ts")).clearNotices
})

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  forgetDrafts()
  clearNotices()
  forgetSends()
  win.localStorage.clear()
  win.document.body.innerHTML = ""
})

const tick = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0))
}

const ask = {
  id: "decide",
  kind: "Ask",
  // The Ask version the page shows; a draft made on another version is dropped on refresh.
  fingerprint: "v1",
  tree: { type: "root", children: [{ type: "mdxJsxFlowElement", name: "Ask", children: [] }] },
  answered: false,
  chosen: [] as string[],
  changed: null,
  comments: [],
  version: 1,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  interactive: {
    type: "ask" as const,
    question: "Which path?",
    multi: false,
    allowText: false,
    options: [
      { id: "a", label: "Do A", recommended: true },
      { id: "b", label: "Do B", recommended: false },
    ],
  },
}

const step = {
  id: "step",
  kind: "ActionRequired",
  tree: {
    type: "root",
    children: [
      {
        type: "mdxJsxFlowElement",
        name: "ActionRequired",
        attributes: [{ name: "label", value: "Mark done" }],
        children: [{ type: "paragraph", children: [{ type: "text", value: "Open the mockups" }] }],
      },
    ],
  },
  answered: false,
  chosen: [] as string[],
  changed: null,
  comments: [],
  version: 1,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  interactive: { type: "action" as const, label: "Mark done" },
}

const view = {
  thread: {
    id: "ws",
    title: "Work",
    state: "waiting",
    summary: "Summary",
    owner: null,
    createdAt: "2026-12-21T10:00:00Z",
    updatedAt: "2026-12-21T10:00:00Z",
  },
  blocks: [ask, step],
  events: [],
  notes: [],
  archives: [],
  turn: { turn: "you", since: null },
  undelivered: [],
  changes: { opened: true, entries: [] },
}

// The hub's fetch, stateful like the hub: a batch that is posted shows as a send on the page, an undo
// or a retry changes it. `batchReply` answers the batch route; `sends` is the page's sends.
function hub(batchReply: () => Response, posted: SendFixture["state"] = "held") {
  const calls: { url: string; init?: RequestInit }[] = []
  const sends: SendFixture[] = []
  globalThis.fetch = mock(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    const path = String(url)
    if (path === "/api/home") return Response.json({ home: [], sessions: [] })
    if (path.startsWith("/api/threads/ws") && !path.endsWith("/batches"))
      return Response.json({ ...view, sends: [...sends] })
    if (path === "/api/threads/ws/batches") {
      const reply = batchReply()
      if (reply.status === 201) {
        const data = (await reply.clone().json()) as { batch: string; holdUntil: string }
        const body = JSON.parse(String(init?.body)) as { id: string; items: { kind: string }[] }
        // As the hub does: the client's id is the batch's.
        const answer = { ...data, batch: body.id, holdMs: 60_000 }
        sends.push(sendFixture(answer, body.items, posted))
        return Response.json(answer, { status: 201 })
      }
      return reply
    }
    const id = path.match(/^\/api\/batches\/([^/]+)(\/retry)?$/)
    if (id && path.endsWith("/retry")) {
      const send = sends.find((x) => x.id === id[1])
      if (send) send.state = "sent"
      return new Response(null, { status: 202 })
    }
    if (id) {
      const at = sends.findIndex((x) => x.id === id[1])
      if (at >= 0) sends.splice(at, 1)
      return new Response(null, { status: 204 })
    }
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  return { calls, sends }
}

type SendFixture = {
  id: string
  at: string
  state: "held" | "sent" | "undelivered"
  holdUntil: string | null
  sentAt: string | null
  ackedAt: string | null
  noListener?: boolean
  unread?: boolean
  items: {
    type: "response"
    id: string
    at: string
    thread: string
    batch: string
    block: string | null
    kind: string
    choice?: string[]
  }[]
}

function sendFixture(
  data: { batch: string; holdUntil: string },
  items: { kind: string }[],
  state: SendFixture["state"],
): SendFixture {
  const at = new Date().toISOString()
  return {
    id: data.batch,
    at,
    state,
    holdUntil: data.holdUntil,
    sentAt: null,
    ackedAt: null,
    items: items.map((item, i) => ({
      type: "response",
      id: `r${i}`,
      at,
      thread: "ws",
      batch: data.batch,
      block: "decide",
      kind: item.kind,
    })),
  }
}

const settle = () => new Promise((r) => setTimeout(r, 20))

const button = (label: string) =>
  [...win.document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent)?.includes(label),
  ) as HTMLButtonElement | undefined

describe("viewer drafts", () => {
  test("a draft survives a re-render and a reload", () => {
    const storage = win.localStorage as unknown as Storage
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const first = createDrafts("ws", storage)
    const dispose = render(
      () => <AskBlock block={ask} ask={ask.interactive} actions={pageActions(first)} />,
      host as unknown as HTMLElement,
    )
    ;(host.querySelectorAll('[role="radio"]')[1] as unknown as HTMLButtonElement).click()
    dispose()

    const again = win.document.createElement("div")
    win.document.body.appendChild(again)
    const reloaded = createDrafts("ws", storage)
    const disposeAgain = render(
      () => <AskBlock block={ask} ask={ask.interactive} actions={pageActions(reloaded)} />,
      again as unknown as HTMLElement,
    )
    expect(again.querySelectorAll('[role="radio"]')[1]?.getAttribute("aria-checked")).toBe("true")
    disposeAgain()
  })

  test("one Send posts one batch with every draft, and the Sent card replaces the toast", async () => {
    const { calls } = hub(() =>
      Response.json(
        { batch: "b1", holdUntil: new Date(Date.now() + 60_000).toISOString() },
        { status: 201 },
      ),
    )
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
    await tick()

    const drafts = draftsFor("ws")
    drafts.pick("decide", "b", false)
    drafts.setDone("step", true)
    drafts.startCompose("step", "Open the mockups")
    drafts.setComposeText("Use the tokens")
    drafts.addComment()
    drafts.setReply("thanks")
    await tick()

    button("Send your reply")?.click()
    await tick()

    const posts = calls.filter((c) => c.init?.method === "POST")
    expect(posts.length).toBe(1)
    expect(posts[0]?.url).toBe("/api/threads/ws/batches")
    const body = JSON.parse(String(posts[0]?.init?.body)) as { items: { kind: string }[] }
    expect(body.items.map((i) => i.kind)).toEqual(["answer", "done", "comment", "reply"])
    await settle()
    expect(win.document.body.textContent).not.toContain("Sent to the agent")
    expect(win.document.querySelector("#sent")?.textContent).toContain("Sent.")
    expect(button("Undo")).toBeDefined()
    dispose()
  })

  test("a rejected batch keeps the drafts and marks the bad item at its block", async () => {
    hub(() =>
      Response.json(
        { error: "bad batch", items: [{ index: 0, error: "choice b is not an option" }] },
        { status: 400 },
      ),
    )
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
    await tick()

    draftsFor("ws").pick("decide", "b", false)
    await tick()
    button("Send 1 answer")?.click()
    await tick()

    expect(draftsFor("ws").counts().answers).toBe(1)
    expect(win.document.body.textContent).toContain("choice b is not an option")
    dispose()
  })

  test("Undo on the snackbar restores the drafts it sent", async () => {
    const { calls } = hub(() =>
      Response.json(
        { batch: "b2", holdUntil: new Date(Date.now() + 60_000).toISOString() },
        { status: 201 },
      ),
    )
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
    await tick()

    draftsFor("ws").pick("decide", "a", false, undefined, "v1")
    await tick()
    button("Send 1 answer")?.click()
    await settle()
    expect(draftsFor("ws").counts().answers).toBe(0)

    button("Undo")?.click()
    await settle()
    expect(
      calls.some((c) => c.init?.method === "DELETE" && c.url.startsWith("/api/batches/")),
    ).toBe(true)
    expect(draftsFor("ws").counts().answers).toBe(1)
    dispose()
  })
})

describe("a stored picture", () => {
  test("holds its space while loading and offers another try when it fails", async () => {
    const { Image } = await import("../src/ui/components/Image.tsx")
    const { PictureSizesContext } = await import("../src/ui/components/picture-sizes.ts")
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const sizes = { "abcdef012345.png": { width: 640, height: 480 } }
    const dispose = render(
      () => (
        <PictureSizesContext.Provider value={() => sizes}>
          <Image src="/a.png" name="abcdef012345.png" />
        </PictureSizesContext.Provider>
      ),
      host as unknown as HTMLElement,
    )
    const image = () => host.querySelector("img")
    expect([image()?.getAttribute("width"), image()?.getAttribute("height")]).toEqual([
      "640",
      "480",
    ])
    expect(host.querySelector('[role="status"]')).not.toBeNull()
    image()?.dispatchEvent(new win.Event("error") as never)
    expect(host.textContent).toContain("Couldn't load this picture")
    const failed = image()
    ;[...host.querySelectorAll("button")].find((b) => b.textContent === "Try again")?.click()
    expect(image()).not.toBe(failed)
    image()?.dispatchEvent(new win.Event("load") as never)
    expect(host.querySelector('[role="status"]')).toBeNull()
    dispose()
  })
})

describe("Html frame", () => {
  test("the page runs in a sandbox with no allow-same-origin", async () => {
    const { HtmlFrame } = await import("../src/ui/components/HtmlFrame.tsx")
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(
      () => <HtmlFrame src="/api/threads/ws/assets/abcdef012345.html" height="300" />,
      host as unknown as HTMLElement,
    )
    const frame = host.querySelector("iframe")
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts")
    expect(frame?.getAttribute("src")).toBe("/api/threads/ws/assets/abcdef012345.html")
    dispose()
  })
})

describe("answered questions", () => {
  const noted = { ...ask, interactive: { ...ask.interactive, allowText: true } }
  const drafts = () => createDrafts("ws", win.localStorage as unknown as Storage)
  const mount = (block: typeof noted & { text?: string }) => {
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(
      () => <AskBlock block={block} ask={block.interactive} actions={pageActions(drafts())} />,
      host as unknown as HTMLElement,
    )
    return { host, dispose }
  }

  test("an answered Ask is one row with its answer, and opens read-only", () => {
    const { host, dispose } = mount({
      ...noted,
      answered: true,
      chosen: ["b"],
      text: "Quicker",
    })
    expect(host.querySelector("textarea")).toBeNull()
    expect(host.querySelectorAll('[role="radio"]')).toHaveLength(0)
    expect(host.textContent).toContain("Which path?")
    expect(host.textContent).toContain("Do B")
    expect(host.textContent).toContain("Quicker")

    ;(host.querySelector("button[aria-expanded]") as unknown as HTMLButtonElement).click()

    const options = [...host.querySelectorAll('[role="radio"]')]
    expect(options).toHaveLength(2)
    expect(options.find((o) => o.getAttribute("aria-checked") === "true")?.textContent).toContain(
      "Do B",
    )
    dispose()
  })

  test("every open Ask ends with a Type your own answer row, with or without allowText", () => {
    const { host, dispose } = mount(ask)
    expect(host.textContent).toContain("Type your own answer…")
    expect(host.textContent).not.toContain("Add a note")
    expect(host.querySelector("input")).toBeNull()

    ;[...host.querySelectorAll("button")]
      .find((b) => b.textContent === "Type your own answer…")
      ?.click()
    expect(host.querySelector("textarea[aria-label='Your own answer']")).not.toBeNull()
    dispose()
  })

  test("an answered text-only Ask shows the typed text as its answer", () => {
    const { host, dispose } = mount({ ...ask, answered: true, chosen: [], text: "Something else" })
    expect(host.textContent).toContain("Something else")
    dispose()
  })
})

describe("the Sent card on the page", () => {
  // An answered Ask folds; the unanswered action stays out of the fold.
  const answered = { ...ask, id: "old", answered: true, chosen: ["a"] } as never
  beforeEach(() => {
    view.blocks = [answered, step as never]
  })
  afterEach(() => {
    view.blocks = [ask, step]
  })
  const sent = (id: string, state: SendFixture["state"], ackedAt: string | null = null) => ({
    ...sendFixture(
      { batch: id, holdUntil: new Date(Date.now() + 60_000).toISOString() },
      [{ kind: "reply" }],
      state,
    ),
    sentAt: state === "held" ? null : new Date().toISOString(),
    ackedAt,
  })
  const renderPage = () => {
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
    return { host, dispose }
  }

  test("a sent page folds under the card, and the fold opens in place", async () => {
    const { sends } = hub(() =>
      Response.json(
        { batch: "b3", holdUntil: new Date(Date.now() + 60_000).toISOString() },
        { status: 201 },
      ),
    )
    const { dispose } = renderPage()
    await tick()
    draftsFor("ws").pick("decide", "b", false)
    await tick()
    button("Send 1 answer")?.click()
    await settle()

    expect(sends).toHaveLength(1)
    const body = win.document.querySelector(".fold-body")
    expect(body?.classList.contains("open")).toBe(false)
    const toggle = [...win.document.querySelectorAll("button[aria-expanded]")].find((b) =>
      b.textContent?.includes("Show the page as you sent it"),
    ) as HTMLButtonElement | undefined
    expect(toggle).toBeDefined()
    toggle?.click()
    await tick()
    expect(body?.classList.contains("open")).toBe(true)
    dispose()
  })

  test("a send that waits for a listener says no agent is listening", async () => {
    const { sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push({ ...sent("b5", "undelivered"), noListener: true })
    const { dispose } = renderPage()
    await tick()

    expect(win.document.querySelector("#sent")?.textContent).toContain("No agent is listening")
    expect(win.document.querySelector("#sent")?.textContent).toContain("when an agent subscribes")
    // Nothing to retry: the hub sends it by itself.
    expect(button("Try again")).toBeUndefined()
    dispose()
  })

  test("a send that was not delivered keeps its items and offers Try again", async () => {
    const { calls, sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push(sent("b4", "undelivered"))
    const { dispose } = renderPage()
    await tick()

    expect(win.document.querySelector("#sent")?.textContent).toContain("Not delivered")
    expect(win.document.querySelector("#sent")?.textContent).toContain("kept on this page")
    button("Try again")?.click()
    await settle()
    expect(calls.some((c) => c.init?.method === "POST" && c.url === "/api/batches/b4/retry")).toBe(
      true,
    )
    dispose()
  })

  test("a Try again that changes nothing says so", async () => {
    const { sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push(sent("b7", "undelivered"))
    const real = globalThis.fetch
    let answer = () => {}
    globalThis.fetch = mock(async (url: string, init?: RequestInit) => {
      if (!String(url).endsWith("/retry")) return real(url, init)
      await new Promise<void>((done) => {
        answer = done
      })
      return new Response(null, { status: 202 })
    }) as unknown as typeof fetch
    const { dispose } = renderPage()
    await tick()

    button("Try again")?.click()
    await tick()
    expect(button("Trying…")?.disabled).toBe(true)
    answer()
    await settle()
    expect(win.document.querySelector("#sent")?.textContent).toContain("Still not delivered")
    expect(button("Try again")?.disabled).toBe(false)
    dispose()
  })

  test("Try again on a reply no agent has read asks the hub to send it again", async () => {
    const { calls, sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push({ ...sent("b6", "sent"), unread: true })
    const { dispose } = renderPage()
    await tick()

    expect(win.document.querySelector("#sent")?.textContent).toContain("Not read yet")
    button("Try again")?.click()
    await settle()
    expect(calls.some((c) => c.init?.method === "POST" && c.url === "/api/batches/b6/retry")).toBe(
      true,
    )
    dispose()
  })

  test("after the agent's write the card is one receipt line, and the page unfolds", async () => {
    const { sends } = hub(() => Response.json({}, { status: 500 }))
    const at = new Date(Date.now() - 600_000).toISOString()
    sends.push({ ...sent("b5", "sent", new Date().toISOString()), at, sentAt: at })
    const { dispose } = renderPage()
    await tick()

    const receipt = win.document.querySelector("#sent")
    expect(receipt?.textContent).toContain("You sent 1 item at")
    expect(receipt?.textContent).toContain("the agent replied at")
    expect(button("Undo")).toBeUndefined()
    // The receipt is up and the agent has written: the page is plain, nothing folds.
    expect(win.document.querySelector(".fold-body")).toBeNull()
    expect(win.document.querySelector("#block-old")).not.toBeNull()
    dispose()
  })
})

describe("the fold and the undo record", () => {
  const send = (id: string, state: SendFixture["state"]) => ({
    ...sendFixture(
      { batch: id, holdUntil: new Date(Date.now() + 60_000).toISOString() },
      [{ kind: "reply" }],
      state,
    ),
    sentAt: new Date().toISOString(),
  })
  const renderPage = () => {
    const host = win.document.createElement("div")
    win.document.body.appendChild(host)
    const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
    return { host, dispose }
  }

  test("a failed send does not fold the page", async () => {
    const { sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push(send("f1", "undelivered"))
    const { dispose } = renderPage()
    await tick()
    expect(win.document.querySelector(".fold-body")).toBeNull()
    expect(win.document.querySelector("#sent")?.textContent).toContain("Not delivered")
    dispose()
  })

  test("blocks that need the user stay outside the fold", async () => {
    const { sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push(send("w1", "sent"))
    const { dispose } = renderPage()
    await tick()
    const fold = win.document.querySelector(".fold-body")
    expect(fold).toBeNull() // both blocks in the fixture are unanswered
    expect(win.document.querySelector("#block-decide")).not.toBeNull()
    expect(win.document.querySelector("#block-step")).not.toBeNull()
    dispose()
  })

  test("a reveal opens the fold, so a block under it can be reached", async () => {
    const { sends } = hub(() => Response.json({}, { status: 500 }))
    sends.push(send("w2", "sent"))
    // Answered block: folds, so the reveal matters.
    view.blocks = [{ ...ask, id: "old", answered: true, chosen: ["a"] } as never, step as never]
    const { dispose } = renderPage()
    await tick()
    const fold = win.document.querySelector(".fold-body")
    expect(fold?.classList.contains("open")).toBe(false)
    win.document.dispatchEvent(new win.Event("threadwrangler:reveal"))
    await tick()
    expect(win.document.querySelector(".fold-body")?.classList.contains("open")).toBe(true)
    view.blocks = [ask, step]
    dispose()
  })

  test("Undo still restores the drafts after the page is re-rendered", async () => {
    hub(() =>
      Response.json(
        { batch: "u1", holdUntil: new Date(Date.now() + 60_000).toISOString() },
        { status: 201 },
      ),
    )
    const first = renderPage()
    await tick()
    draftsFor("ws").pick("decide", "a", false, undefined, "v1")
    await tick()
    button("Send 1 answer")?.click()
    await settle()
    expect(draftsFor("ws").counts().answers).toBe(0)
    first.dispose()

    const again = renderPage()
    await tick()
    button("Undo")?.click()
    await settle()
    expect(draftsFor("ws").counts().answers).toBe(1)
    again.dispose()
  })
})
