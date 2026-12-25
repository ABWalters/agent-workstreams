import { describe, expect, test } from "bun:test"
import type { BlockView, SentSend } from "@threadwrangler/contract"
import { sentPhase, sentSummary } from "@threadwrangler/contract"
import {
  agentWords,
  foldSegments,
  keptLine,
  sentDay,
  sentLine,
  sentLines,
} from "@threadwrangler/core"
import { markHeld, takeStamp } from "../src/ui/sent.ts"

const MIN = 60_000
const at = Date.parse("2026-12-21T20:00:00Z")
const iso = (ms: number) => new Date(ms).toISOString()

function send(over: Partial<SentSend> & { id: string }): SentSend {
  return {
    at: iso(at),
    state: "sent",
    holdUntil: null,
    sentAt: iso(at + 5_000),
    ackedAt: null,
    noListener: false,
    items: [],
    ...over,
  }
}

describe("the Sent card's phase", () => {
  test("a held send is the hold phase; undelivered is failed; sent is waiting", () => {
    expect(sentPhase([send({ id: "a", state: "held", holdUntil: iso(at + 5_000) })])).toBe("hold")
    expect(sentPhase([send({ id: "a", state: "undelivered" })])).toBe("failed")
    expect(sentPhase([send({ id: "a" })])).toBe("waiting")
  })

  test("a held send outranks a waiting one, and a failed one outranks a waiting one", () => {
    const waiting = send({ id: "a" })
    expect(sentPhase([waiting, send({ id: "b", state: "held", holdUntil: iso(at) })])).toBe("hold")
    expect(sentPhase([waiting, send({ id: "b", state: "undelivered" })])).toBe("failed")
  })

  test("once the agent has written, only the receipt remains; nothing when no send", () => {
    expect(sentPhase([send({ id: "a", ackedAt: iso(at + MIN) })])).toBe("receipt")
    expect(sentPhase([])).toBeNull()
  })

  test("Home's summary counts every pending item and reads the first send's time", () => {
    const sends = [
      send({ id: "a", items: [{ type: "response" } as never, { type: "response" } as never] }),
      send({ id: "b", items: [{ type: "response" } as never] }),
      send({ id: "c", ackedAt: iso(at) }),
    ]
    expect(sentSummary(sends)).toEqual({ phase: "waiting", items: 3, since: iso(at + 5_000) })
    expect(sentSummary([send({ id: "d", ackedAt: iso(at) })])).toBeNull()
  })
})

describe("the words", () => {
  test("the wait reads in minutes, then in hours once an hour has passed", () => {
    expect(agentWords(iso(at), at + 12 * MIN)).toBe("with the agent for 12 min")
    expect(agentWords(iso(at), at + 14 * 60 * MIN)).toBe("no reply in 14 h")
  })

  test("after an hour the send is named by its day", () => {
    expect(sentDay(iso(at), at + 12 * MIN)).toBe("")
    expect(sentDay(iso(at), at + 90 * MIN)).toMatch(/^Sent at /)
    expect(sentDay(iso(at), at + 26 * 60 * MIN)).toBe("Sent yesterday")
  })

  test("Home's line says what is pending", () => {
    const base = { since: iso(at), items: 4 }
    expect(sentLine({ ...base, phase: "hold" }, at)).toBe("Sent 4 items")
    expect(sentLine({ ...base, phase: "failed" }, at)).toBe("Not delivered · 4 items kept")
    expect(sentLine({ ...base, phase: "waiting" }, at + 12 * MIN)).toBe(
      "Sent 4 items · with the agent for 12 min",
    )
  })
})

describe("what a send contained, read against the page", () => {
  const ask = {
    id: "decide",
    kind: "Ask",
    interactive: {
      type: "ask",
      question: "Which layout?",
      multi: false,
      allowText: false,
      options: [
        { id: "a", label: "Effect UI", recommended: true },
        { id: "b", label: "Grid", recommended: false },
      ],
    },
  } as unknown as BlockView

  test("answers show the question, the chosen option's label and any text", () => {
    const lines = sentLines(
      [
        {
          type: "response",
          id: "r1",
          at: iso(at),
          thread: "ws",
          batch: "b",
          block: "decide",
          kind: "answer",
          choice: ["b"],
          text: "Quicker",
        },
      ],
      [ask],
    )
    expect(lines).toEqual([{ label: "Answer", text: "Which layout? → Grid · Quicker" }])
  })

  test("a comment names its quote; a reply is its text", () => {
    const lines = sentLines(
      [
        {
          type: "response",
          id: "r1",
          at: iso(at),
          thread: "ws",
          batch: "b",
          block: "decide",
          kind: "comment",
          text: "Collapse it",
          quote: "Diff header",
        },
        {
          type: "response",
          id: "r2",
          at: iso(at),
          thread: "ws",
          batch: "b",
          block: null,
          kind: "reply",
          text: "Ship it",
        },
      ],
      [ask],
    )
    expect(lines).toEqual([
      { label: "Comment", text: "On “Diff header”: Collapse it" },
      { label: "Reply", text: "Ship it" },
    ])
  })
})

describe("the stamp plays once, after a hold in this page", () => {
  test("a send that was never held here is not stamped", () => {
    expect(takeStamp(["never-held"])).toBe(false)
  })

  test("a held send is stamped on the next mount, and only once", () => {
    markHeld("stamp-1")
    expect(takeStamp(["stamp-1"])).toBe(true)
    expect(takeStamp(["stamp-1"])).toBe(false)
  })
})

describe("what folds", () => {
  const block = (id: string) => ({ id }) as unknown as BlockView
  test("blocks that need the user are never folded; the rest fold in runs, in page order", () => {
    const [a, b, c, d] = ["a", "b", "c", "d"].map(block)
    const needs = (x: BlockView) => x.id === "b" || x.id === "d"
    const runs = foldSegments([a, b, c, d] as BlockView[], needs)
    expect(runs.map((r) => [r.fold, r.blocks.map((x) => x.id)])).toEqual([
      [true, ["a"]],
      [false, ["b"]],
      [true, ["c"]],
      [false, ["d"]],
    ])
  })
})

describe("the kept line agrees with the count", () => {
  test("one item is singular", () => {
    expect(keptLine(1)).toBe("Your 1 item is kept on this page.")
    expect(keptLine(4)).toBe("Your 4 items are kept on this page.")
  })
})
