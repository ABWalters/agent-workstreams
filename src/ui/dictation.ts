// Voice dictation: tap to record, tap to stop, the hub turns the clip into text and `onText` gets
// it. It never sends anything. The clip is kept in memory when turning it into text fails, so Try
// again does not lose it. The browser pieces are injectable so a test can drive them.
import { createSignal, onCleanup } from "solid-js"
import { type Clip, transcribe as hubTranscribe } from "./compose-api.ts"

export const MAX_SECONDS = 300
// Speech needs little: 32 kbit/s keeps five minutes near 1.2 MB, well under the hub's 4 MB.
const BITS_PER_SECOND = 32_000
const MIME_ORDER = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
export const BARS = 36

export type Phase = "idle" | "recording" | "transcribing" | "failed" | "offline" | "blocked"

// The first recording type the browser can make: webm in Chrome and Firefox, mp4 in Safari.
export function pickMime(isSupported: (type: string) => boolean): string | undefined {
  return MIME_ORDER.find((type) => isSupported(type))
}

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

type Track = {
  addEventListener: (type: string, listener: () => void) => void
  stop: () => void
}
type Stream = { getTracks: () => Track[] }
type Rec = {
  state: string
  mimeType: string
  ondataavailable: ((e: { data: Blob }) => void) | null
  onstop: (() => void) | null
  start: (slice?: number) => void
  stop: () => void
}
export type RecorderClass = {
  new (stream: Stream, options?: { mimeType?: string; audioBitsPerSecond?: number }): Rec
  isTypeSupported?: (type: string) => boolean
}

export type DictationEnv = {
  getUserMedia: () => Promise<Stream>
  Recorder: RecorderClass | undefined
  now: () => number
  // Calls `fn` every `ms` until the returned function is called.
  repeat: (fn: () => void, ms: number) => () => void
  online: () => boolean
  // A level between 0 and 1 for the live wave; null when the browser cannot measure one.
  meter: (stream: Stream) => { read: () => number; close: () => void } | null
  transcribe: (clip: Clip, signal: AbortSignal) => Promise<string>
}

const BLOCKED = ["NotAllowedError", "SecurityError", "PermissionDeniedError"]

function browserEnv(): DictationEnv {
  return {
    getUserMedia: () =>
      navigator.mediaDevices.getUserMedia({ audio: true }) as unknown as Promise<Stream>,
    Recorder: typeof MediaRecorder === "undefined" ? undefined : (MediaRecorder as never),
    now: () => Date.now(),
    repeat: (fn, ms) => {
      const id = setInterval(fn, ms)
      return () => clearInterval(id)
    },
    online: () => navigator.onLine !== false,
    meter: (stream) => {
      try {
        const context = new AudioContext()
        const analyser = context.createAnalyser()
        analyser.fftSize = 256
        context.createMediaStreamSource(stream as unknown as MediaStream).connect(analyser)
        const data = new Uint8Array(analyser.fftSize)
        return {
          read: () => {
            analyser.getByteTimeDomainData(data)
            let peak = 0
            for (const v of data) peak = Math.max(peak, Math.abs(v - 128))
            return Math.min(1, peak / 64)
          },
          close: () => void context.close(),
        }
      } catch {
        return null
      }
    },
    transcribe: (clip, signal) => hubTranscribe(clip, signal),
  }
}

export function createDictation(options: {
  onText: (text: string) => void
  env?: Partial<DictationEnv>
}) {
  const env = { ...browserEnv(), ...options.env }
  const [phase, setPhase] = createSignal<Phase>("idle")
  const [seconds, setSeconds] = createSignal(0)
  const [levels, setLevels] = createSignal<number[]>(Array(BARS).fill(0))
  const [message, setMessage] = createSignal<string | null>(null)
  const [notice, setNotice] = createSignal<string | null>(null)

  let clip: Clip | null = null
  let rec: Rec | null = null
  let stream: Stream | null = null
  let chunks: Blob[] = []
  let startedAt = 0
  let stopTicks: () => void = () => {}
  let meter: ReturnType<DictationEnv["meter"]> = null
  let abort: AbortController | null = null
  let why: string | null = null

  const release = () => {
    stopTicks()
    stopTicks = () => {}
    meter?.close()
    meter = null
    for (const track of stream?.getTracks() ?? []) track.stop()
    stream = null
  }

  const run = async () => {
    if (!clip) return
    setMessage(null)
    if (!env.online()) {
      setPhase("offline")
      return
    }
    setPhase("transcribing")
    abort = new AbortController()
    try {
      const text = (await env.transcribe(clip, abort.signal)).trim()
      if (!text) {
        setMessage("Nothing was heard. The recording is kept.")
        setPhase("failed")
        return
      }
      clip = null
      setPhase("idle")
      options.onText(text)
    } catch (error) {
      if (abort.signal.aborted) {
        setMessage("Stopped. The recording is kept.")
        setPhase("failed")
      } else if (error instanceof TypeError) {
        setPhase("offline")
      } else {
        setMessage(`${(error as Error).message} The recording is kept.`)
        setPhase("failed")
      }
    }
  }

  const finish = () => {
    const type = rec?.mimeType || chunks[0]?.type || "audio/webm"
    const length = Math.max(1, (env.now() - startedAt) / 1000)
    release()
    rec = null
    const blob = new Blob(chunks, { type })
    chunks = []
    setNotice(why)
    why = null
    if (blob.size === 0) {
      setMessage("Nothing was recorded.")
      setPhase("failed")
      return
    }
    clip = { blob, seconds: Math.min(length, MAX_SECONDS), mime: type }
    void run()
  }

  // Stops the take; the clip is turned into text once the recorder has flushed it.
  const stop = (reason: string | null = null) => {
    if (!rec || rec.state === "inactive") return
    why = reason
    rec.stop()
  }

  const start = async () => {
    if (phase() === "recording" || phase() === "transcribing") return
    setMessage(null)
    setNotice(null)
    clip = null
    if (!env.Recorder) {
      setMessage("This browser cannot record audio. Use the keyboard's dictation key.")
      setPhase("blocked")
      return
    }
    try {
      stream = await env.getUserMedia()
    } catch (error) {
      const name = (error as Error).name
      setMessage(
        BLOCKED.includes(name)
          ? "The microphone is blocked. Allow it in the browser's site settings, or use the keyboard's dictation key."
          : "No microphone was found. Use the keyboard's dictation key.",
      )
      setPhase("blocked")
      return
    }
    const type = pickMime((t) => env.Recorder?.isTypeSupported?.(t) ?? false)
    rec = new env.Recorder(stream, {
      ...(type ? { mimeType: type } : {}),
      audioBitsPerSecond: BITS_PER_SECOND,
    })
    chunks = []
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    rec.onstop = finish
    for (const track of stream.getTracks()) {
      // The microphone was taken away (a call, another app): keep what was said.
      track.addEventListener("ended", () => stop("The recording was interrupted."))
      track.addEventListener("mute", () => stop("The recording was interrupted."))
    }
    meter = env.meter(stream)
    startedAt = env.now()
    setSeconds(0)
    setLevels(Array(BARS).fill(0))
    rec.start(1000)
    setPhase("recording")
    stopTicks = env.repeat(() => {
      const elapsed = (env.now() - startedAt) / 1000
      setSeconds(elapsed)
      setLevels((prev) => [...prev.slice(1), meter?.read() ?? 0])
      if (elapsed >= MAX_SECONDS) stop("It stopped at 5:00.")
    }, 100)
  }

  const discard = () => {
    abort?.abort()
    // A take still being recorded is dropped: no completion handler, no mic, no timer, no audio.
    if (rec) {
      rec.onstop = null
      if (rec.state !== "inactive") rec.stop()
      rec = null
    }
    release()
    chunks = []
    why = null
    clip = null
    setMessage(null)
    setPhase("idle")
  }

  // Leaving the page or the network coming back.
  const onHidden = () => {
    if (typeof document !== "undefined" && document.hidden) stop("Recording stopped when you left.")
  }
  const onOnline = () => {
    if (phase() === "offline") void run()
  }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onHidden)
  if (typeof window !== "undefined") window.addEventListener("online", onOnline)
  onCleanup(() => {
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onHidden)
    if (typeof window !== "undefined") window.removeEventListener("online", onOnline)
    abort?.abort()
    if (rec && rec.state !== "inactive") {
      rec.onstop = null
      rec.stop()
    }
    release()
  })

  return {
    phase,
    seconds,
    levels,
    message,
    notice,
    start: () => void start(),
    stop: () => stop(),
    // Stops a transcription in flight; the clip stays for Try again.
    cancel: () => abort?.abort(),
    retry: () => void run(),
    discard,
    clearNotice: () => setNotice(null),
    hasClip: () => clip !== null,
  }
}

export type Dictation = ReturnType<typeof createDictation>
