import { describe, expect, test } from "bun:test"
import type { Change } from "@status-hub/core"
import {
  coalesce,
  connectLive,
  type StreamLike as EventSourceLike,
  keepRows,
  readsFor,
} from "@status-hub/core"

// A stream the test drives by hand: it emits events, fails, and reopens like a browser's.
class FakeStream implements EventSourceLike {
  readyState = 0
  onopen: ((event: Event) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  private listeners = new Map<string, (event: { data: string }) => void>()
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (event: { data: string }) => void) {
    this.listeners.set(type, listener)
  }
  close() {
    this.readyState = 2
  }
  open() {
    this.readyState = 1
    this.onopen?.(new Event("open"))
  }
  fail() {
    this.readyState = 0
    this.onerror?.(new Event("error"))
  }
  emit(type: string, data: unknown) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) })
  }
}

// Event targets that record their listeners, standing in for document and window.
function target() {
  const listeners = new Map<string, Set<() => void>>()
  return {
    addEventListener(type: string, listener: () => void) {
      const set = listeners.get(type) ?? new Set()
      set.add(listener)
      listeners.set(type, set)
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener)
    },
    fire(type: string) {
      for (const listener of [...(listeners.get(type) ?? [])]) listener()
    },
    count(type: string) {
      return listeners.get(type)?.size ?? 0
    },
  }
}

const listen = (on: ReturnType<typeof target>, type: string) => (listener: () => void) => {
  on.addEventListener(type, listener)
  return () => on.removeEventListener(type, listener)
}

function harness(withStream = true) {
  const streams: FakeStream[] = []
  const document = Object.assign(target(), { visibilityState: "visible" })
  const window = target()
  const env = {
    network: {
      openStream: withStream
        ? (url: string) => {
            const stream = new FakeStream(url)
            streams.push(stream)
            return stream
          }
        : undefined,
      onOnline: listen(window, "online"),
    },
    focus: {
      isFocused: () => document.visibilityState === "visible",
      onFocus: (listener: () => void) => {
        const offs = [
          listen(document, "visibilitychange")(listener),
          listen(window, "pageshow")(listener),
        ]
        return () => {
          for (const off of offs) off()
        }
      },
    },
  }
  const calls = { changes: [] as Change[], resyncs: 0 }
  const disconnect = connectLive(
    {
      change: (change) => calls.changes.push(change),
      resync: () => {
        calls.resyncs++
      },
    },
    env,
  )
  return { streams, document, window, calls, disconnect }
}

describe("live changes", () => {
  test("a change event reaches the handler as the hub wrote it", () => {
    const { streams, calls } = harness()
    streams[0]?.emit("change", {
      workstream: "ship",
      home: true,
      batch: { id: "b", state: "sent" },
    })

    expect(calls.changes).toEqual([
      { workstream: "ship", home: true, batch: { id: "b", state: "sent" } },
    ])
  })

  test("the first connection does not resync; a reconnect after an error does, once", () => {
    const { streams, calls } = harness()
    streams[0]?.open()
    expect(calls.resyncs).toBe(0)

    streams[0]?.fail()
    streams[0]?.open()
    expect(calls.resyncs).toBe(1)
    streams[0]?.open()
    expect(calls.resyncs).toBe(1)
  })
})

describe("re-reading after a sleep or a dropped network", () => {
  test("becoming visible again re-reads; hiding does not", () => {
    const { document, calls } = harness()
    document.visibilityState = "hidden"
    document.fire("visibilitychange")
    expect(calls.resyncs).toBe(0)

    document.visibilityState = "visible"
    document.fire("visibilitychange")
    expect(calls.resyncs).toBe(1)
  })

  test("a page shown from the back-forward cache re-reads", () => {
    const { window, calls } = harness()
    window.fire("pageshow")
    expect(calls.resyncs).toBe(1)
  })

  test("the network coming back re-reads", () => {
    const { window, calls } = harness()
    window.fire("online")
    expect(calls.resyncs).toBe(1)
  })

  test("a stream the browser closed is opened again when the page is shown", () => {
    const { streams, document, calls } = harness()
    streams[0]?.open()
    streams[0]?.close()

    document.fire("visibilitychange")
    expect(streams).toHaveLength(2)
    expect(streams[1]?.url).toBe("/events")
    expect(calls.resyncs).toBe(1)
  })

  test("without an EventSource, the page still re-reads when it is shown", () => {
    const { document, calls } = harness(false)
    document.fire("visibilitychange")
    expect(calls.resyncs).toBe(1)
  })

  test("disconnecting closes the stream and removes every listener", () => {
    const { streams, document, window, disconnect } = harness()
    disconnect()
    expect(streams[0]?.readyState).toBe(2)
    expect(document.count("visibilitychange")).toBe(0)
    expect(window.count("pageshow")).toBe(0)
    expect(window.count("online")).toBe(0)
  })
})

describe("which reads a write needs", () => {
  const change = (workstream: string, home: boolean): Change => ({ workstream, home })

  test("a write for this page re-reads the page", () => {
    expect(readsFor(change("ship", false), "ship")).toEqual({ view: true, home: false })
  })

  test("a write for another workstream re-reads Home only when Home may change", () => {
    expect(readsFor(change("other", false), "ship")).toEqual({ view: false, home: false })
    expect(readsFor(change("other", true), "ship")).toEqual({ view: false, home: true })
  })
})

describe("one read per frame", () => {
  test("many asks in one frame make one read; the next frame can read again", () => {
    const frames: (() => void)[] = []
    let reads = 0
    const read = coalesce(
      () => {
        reads++
      },
      (cb) => frames.push(cb),
    )
    read()
    read()
    read()
    expect(frames).toHaveLength(1)

    frames.shift()?.()
    expect(reads).toBe(1)
    read()
    expect(frames).toHaveLength(1)
  })
})

describe("rows keep their identity across a re-read", () => {
  const key = (row: { id: string }) => row.id

  test("an unchanged row is the same object; a changed row is the new one", () => {
    const first = [
      { id: "a", text: "same" },
      { id: "b", text: "old" },
    ]
    const kept = keepRows(
      first,
      [
        { id: "a", text: "same" },
        { id: "b", text: "new" },
      ],
      key,
    )

    expect(kept[0]).toBe(first[0])
    expect(kept[1]).toEqual({ id: "b", text: "new" })
    expect(kept[1]).not.toBe(first[1])
  })

  test("without a previous read, the rows are the new ones", () => {
    const next = [{ id: "a", text: "x" }]
    expect(keepRows(undefined, next, key)).toEqual(next)
  })
})
