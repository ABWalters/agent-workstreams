// Voice dictation: tap to record, tap to stop, the hub turns the clip into text and `onText` gets
// it. `send` stops the same way and asks the client to send once the text is in. That ask is dropped
// if anything goes wrong, so a later Try again only writes the text. The clip is kept in memory when
// turning it into text fails, so Try again does not lose it. The microphone is the client's (the `mic` port).
import { createStore } from "./store.ts"

export const MAX_SECONDS = 300
export const BARS = 36

export type DictationPhase =
  | "idle"
  | "recording"
  | "transcribing"
  | "failed"
  | "offline"
  | "blocked"

export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

// Text inserted at the caret (or over the selection). `caret` is where the cursor goes after it.
export function insertAt(value: string, start: number, end: number, text: string) {
  const before = value.slice(0, start)
  const after = value.slice(end)
  const lead = before && !/\s$/.test(before) ? " " : ""
  const tail = after && !/^\s/.test(after) ? " " : ""
  const head = `${before}${lead}${text}`
  return { value: `${head}${tail}${after}`, caret: head.length + tail.length }
}

export type Recording<Audio> = { audio: Audio; mime: string }
// One take under way. `stop` resolves to null when nothing was recorded.
export type Take<Audio> = {
  stop(): Promise<Recording<Audio> | null>
  discard(): void
  // A level between 0 and 1 for the live wave.
  level(): number
}
export type Clip<Audio> = Recording<Audio> & { seconds: number }

export type DictationPorts<Audio> = {
  // Starts recording; `interrupted` is called if the microphone is taken away. Absent where the
  // client cannot record.
  mic?: (interrupted: () => void) => Promise<Take<Audio>>
  // What to say when the client cannot record, or may not.
  words: { unsupported: string; blocked: string; missing: string }
  transcribe(clip: Clip<Audio>, signal: AbortSignal): Promise<string>
  now(): number
  // Calls `fn` every `ms` until the returned function is called.
  repeat(fn: () => void, ms: number): () => void
  online(): boolean
  // `send`: append the text and send with the composer's normal send.
  onText(text: string, send: boolean): void
}

type State = {
  phase: DictationPhase
  seconds: number
  levels: number[]
  message: string | null
  notice: string | null
  // Stopped with `send`: the composer's own send waits for the text.
  sendNext: boolean
}

const BLOCKED = ["NotAllowedError", "SecurityError", "PermissionDeniedError"]
const silent = () => Array<number>(BARS).fill(0)

export function createDictationCore<Audio>(ports: DictationPorts<Audio>) {
  const store = createStore<State>({
    phase: "idle",
    seconds: 0,
    levels: silent(),
    message: null,
    notice: null,
    sendNext: false,
  })
  const set = (patch: Partial<State>) => store.set({ ...store.getSnapshot(), ...patch })
  const phase = () => store.getSnapshot().phase

  let clip: Clip<Audio> | null = null
  let take: Take<Audio> | null = null
  let startedAt = 0
  let stopTicks: () => void = () => {}
  let abort: AbortController | null = null
  // Rises with each take and each discard, so a late answer from an old one is ignored.
  let turn = 0

  let running = false
  // `quiet`: a try nobody asked for, which leaves "offline" showing until it gets through.
  const run = async (quiet = false) => {
    if (!clip || running) return
    set({ message: null })
    if (!ports.online()) return set({ phase: "offline", sendNext: false })
    if (!quiet) set({ phase: "transcribing" })
    running = true
    abort = new AbortController()
    const signal = abort.signal
    try {
      const text = (await ports.transcribe(clip, signal)).trim()
      // Cancelled or discarded after the hub had already answered.
      if (signal.aborted) throw new Error("cancelled")
      if (!text) {
        const message = "Nothing was heard. The recording is kept."
        return set({ phase: "failed", message, sendNext: false })
      }
      clip = null
      const send = store.getSnapshot().sendNext
      set({ phase: "idle", sendNext: false })
      ports.onText(text, send)
    } catch (error) {
      // Discarded: there is nothing left to report.
      if (!clip) return
      set({ sendNext: false })
      if (signal.aborted) {
        set({ phase: "failed", message: "Stopped. The recording is kept." })
      } else if (error instanceof TypeError) {
        set({ phase: "offline" })
      } else {
        set({ phase: "failed", message: `${(error as Error).message} The recording is kept.` })
      }
    } finally {
      // A newer try owns the flag once this one was discarded.
      if (signal === abort?.signal) running = false
    }
  }

  let starting = false
  // Stops the take; the clip is turned into text once the recorder has flushed it.
  const stop = async (reason: string | null = null, send = false) => {
    // Asked to stop before the microphone was ready: it never starts.
    if (starting) turn++
    const current = take
    if (!current) return
    take = null
    stopTicks()
    set({ sendNext: send })
    const at = turn
    const length = Math.max(1, (ports.now() - startedAt) / 1000)
    const recorded = await current.stop().catch(() => null)
    if (at !== turn) return
    set({ notice: reason })
    if (!recorded) {
      return set({ phase: "failed", message: "Nothing was recorded.", sendNext: false })
    }
    clip = { ...recorded, seconds: Math.min(length, MAX_SECONDS) }
    await run()
  }

  const start = async () => {
    if (starting || phase() === "recording" || phase() === "transcribing") return
    set({ message: null, notice: null, sendNext: false })
    clip = null
    if (!ports.mic) return set({ phase: "blocked", message: ports.words.unsupported })
    starting = true
    const at = ++turn
    let next: Take<Audio>
    try {
      next = await ports.mic(() => void stop("The recording was interrupted."))
    } catch (error) {
      const blocked = BLOCKED.includes((error as Error).name)
      return set({ phase: "blocked", message: ports.words[blocked ? "blocked" : "missing"] })
    } finally {
      starting = false
    }
    if (at !== turn) return next.discard()
    take = next
    startedAt = ports.now()
    set({ phase: "recording", seconds: 0, levels: silent() })
    stopTicks = ports.repeat(() => {
      const elapsed = (ports.now() - startedAt) / 1000
      const levels = [...store.getSnapshot().levels.slice(1), take?.level() ?? 0]
      set({ seconds: elapsed, levels })
      if (elapsed >= MAX_SECONDS) void stop("It stopped at 5:00.")
    }, 100)
  }

  const drop = () => {
    turn++
    abort?.abort()
    abort = null
    running = false
    stopTicks()
    // A take still being recorded is dropped: no mic, no timer, no audio.
    take?.discard()
    take = null
    clip = null
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    start: () => void start(),
    stop: (reason?: string) => void stop(reason),
    // Stop, turn it into text and send. Only the user's own tap: never an interruption or the limit.
    send: () => void stop(null, true),
    // Stops a transcription in flight; the clip stays for Try again.
    cancel: () => abort?.abort(),
    retry: () => void run(),
    // The network came back.
    reconnected() {
      if (phase() === "offline") void run(true)
    },
    discard() {
      drop()
      set({ phase: "idle", message: null, sendNext: false })
    },
    clearNotice: () => set({ notice: null }),
    hasClip: () => clip !== null,
    dispose: drop,
  }
}
