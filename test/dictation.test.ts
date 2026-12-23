import { describe, expect, test } from "bun:test"
import { createRoot } from "solid-js"
import { ApiError } from "../src/ui/compose-api.ts"
import {
  createDictation,
  type DictationEnv,
  insertAt,
  MAX_SECONDS,
  pickMime,
  type RecorderClass,
} from "../src/ui/dictation.ts"

// A recorder that holds a few bytes and flushes them when stopped, like MediaRecorder does.
function fakes(type = "audio/webm;codecs=opus") {
  const listeners: Record<string, () => void> = {}
  const tracks = [
    { addEventListener: (name: string, fn: () => void) => (listeners[name] = fn), stop: () => {} },
  ]
  class Recorder {
    static isTypeSupported = (t: string) => t === type
    state = "inactive"
    mimeType: string
    ondataavailable: ((e: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    constructor(_: unknown, options?: { mimeType?: string }) {
      this.mimeType = options?.mimeType ?? ""
    }
    start() {
      this.state = "recording"
    }
    stop() {
      this.state = "inactive"
      this.ondataavailable?.({ data: new Blob([new Uint8Array(100)], { type: this.mimeType }) })
      this.onstop?.()
    }
  }
  let clock = 0
  let tick: () => void = () => {}
  const sent: { mime: string; seconds: number; size: number }[] = []
  let result: () => Promise<string> = async () => "Roll out Friday"
  let online = true
  const env: Partial<DictationEnv> = {
    getUserMedia: async () => ({ getTracks: () => tracks }),
    Recorder: Recorder as unknown as RecorderClass,
    now: () => clock,
    repeat: (fn) => {
      tick = fn
      return () => {}
    },
    online: () => online,
    meter: () => null,
    transcribe: async (clip) => {
      sent.push({ mime: clip.mime, seconds: clip.seconds, size: clip.blob.size })
      return result()
    },
  }
  return {
    env,
    sent,
    listeners,
    advance: (seconds: number) => {
      clock += seconds * 1000
      tick()
    },
    setResult: (fn: () => Promise<string>) => (result = fn),
    setOnline: (value: boolean) => (online = value),
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

function setup(f = fakes()) {
  const texts: string[] = []
  const d = createRoot(() => createDictation({ onText: (t) => texts.push(t), env: f.env }))
  return { d, f, texts }
}

describe("dictation", () => {
  test("picks webm where the browser records it and mp4 on Safari", () => {
    expect(pickMime((t) => t.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus")
    expect(pickMime((t) => t === "audio/mp4")).toBe("audio/mp4")
    expect(pickMime(() => false)).toBeUndefined()
  })

  test("tap, talk, tap: the transcript arrives as text and nothing else happens", async () => {
    const { d, f, texts } = setup()
    d.start()
    await flush()
    expect(d.phase()).toBe("recording")
    f.advance(12)
    expect(d.seconds()).toBe(12)
    d.stop()
    await flush()
    expect(texts).toEqual(["Roll out Friday"])
    expect(d.phase()).toBe("idle")
    expect(f.sent[0]).toMatchObject({ mime: "audio/webm;codecs=opus", seconds: 12 })
  })

  test("discarding while recording stops the take and sends nothing", async () => {
    const { d, f, texts } = setup()
    d.start()
    await flush()
    f.advance(3)
    d.discard()
    f.advance(MAX_SECONDS)
    await flush()
    expect(d.phase()).toBe("idle")
    expect(f.sent).toHaveLength(0)
    expect(texts).toEqual([])
  })

  test("stops by itself at five minutes and says so", async () => {
    const { d, f, texts } = setup()
    d.start()
    await flush()
    f.advance(MAX_SECONDS - 1)
    expect(d.phase()).toBe("recording")
    f.advance(1)
    await flush()
    expect(texts).toHaveLength(1)
    expect(d.notice()).toContain("5:00")
  })

  test("a failure keeps the audio; Try again sends the same clip", async () => {
    const { d, f, texts } = setup()
    f.setResult(async () => {
      throw new ApiError("The speech service could not turn this into text.", 502)
    })
    d.start()
    await flush()
    f.advance(5)
    d.stop()
    await flush()
    expect(d.phase()).toBe("failed")
    expect(d.message()).toContain("The recording is kept")
    expect(d.hasClip()).toBe(true)

    f.setResult(async () => "Second time")
    d.retry()
    await flush()
    expect(texts).toEqual(["Second time"])
    expect(f.sent).toHaveLength(2)
    expect(f.sent[1]?.size).toBe(f.sent[0]?.size ?? -1)
    expect(d.hasClip()).toBe(false)
  })

  test("offline: the clip waits, and turns into text when the network is back", async () => {
    const { d, f, texts } = setup()
    f.setOnline(false)
    d.start()
    await flush()
    f.advance(3)
    d.stop()
    await flush()
    expect(d.phase()).toBe("offline")
    expect(f.sent).toHaveLength(0)
    f.setOnline(true)
    d.retry()
    await flush()
    expect(texts).toEqual(["Roll out Friday"])
  })

  test("a refused microphone says how to allow it, and offers the keyboard", async () => {
    const f = fakes()
    f.env.getUserMedia = async () => {
      throw Object.assign(new Error("denied"), { name: "NotAllowedError" })
    }
    const { d } = setup(f)
    d.start()
    await flush()
    expect(d.phase()).toBe("blocked")
    expect(d.message()).toContain("site settings")
    expect(d.message()).toContain("dictation key")
  })

  test("losing the microphone mid-recording keeps what was said", async () => {
    const { d, f, texts } = setup()
    d.start()
    await flush()
    f.advance(8)
    f.listeners.mute?.()
    await flush()
    expect(texts).toEqual(["Roll out Friday"])
    expect(d.notice()).toContain("interrupted")
  })

  test("text goes in at the caret with a space on each side where it is needed", () => {
    expect(insertAt("Roll out", 8, 8, "Friday")).toEqual({ value: "Roll out Friday", caret: 15 })
    expect(insertAt("Roll out.", 4, 4, "on")).toEqual({ value: "Roll on out.", caret: 7 })
    expect(insertAt("", 0, 0, "Hi")).toEqual({ value: "Hi", caret: 2 })
  })
})

describe("stop and send", () => {
  async function recording(result: () => Promise<string> = async () => "Roll out Friday") {
    const f = fakes()
    f.setResult(result)
    const got: [string, boolean][] = []
    const d = createRoot(() =>
      createDictation({ onText: (text, send) => got.push([text, send]), env: f.env }),
    )
    d.start()
    await flush()
    return { d, f, got }
  }

  test("the text arrives marked to be sent; plain stop does not mark it", async () => {
    const { d, got } = await recording()
    d.send()
    await flush()
    d.start()
    await flush()
    d.stop()
    await flush()
    expect(got).toEqual([
      ["Roll out Friday", true],
      ["Roll out Friday", false],
    ])
  })

  test("a failed or empty take is not sent, and Try again only writes the text", async () => {
    for (const bad of [async () => "", () => Promise.reject(new Error("No."))]) {
      const { d, f, got } = await recording(bad)
      d.send()
      await flush()
      expect(d.phase()).toBe("failed")
      expect(d.sendNext()).toBe(false)
      f.setResult(async () => "Again")
      d.retry()
      await flush()
      expect(got).toEqual([["Again", false]])
    }
  })

  test("cancelling while it transcribes sends nothing, even if the answer already came", async () => {
    let answer: (text: string) => void = () => {}
    const { d, got } = await recording(() => new Promise((r) => (answer = r)))
    d.send()
    await flush()
    expect(d.sendNext()).toBe(true)
    d.cancel()
    answer("Too late")
    await flush()
    expect(got).toEqual([])
    expect(d.sendNext()).toBe(false)
  })
})
