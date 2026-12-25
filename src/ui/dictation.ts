// Voice dictation: tap to record, tap to stop, the hub turns the clip into text and `onText` gets
// it. It never sends anything. The clip is kept in memory when turning it into text fails, so Try
// again does not lose it. The browser pieces are injectable so a test can drive them.
import {
  BARS,
  clockText,
  createDictationCore,
  type DictationPhase,
  insertAt,
  MAX_SECONDS,
  type Take,
} from "@threadwrangler/core"
import { createSignal, onCleanup } from "solid-js"
import { type Clip, transcribe as hubTranscribe } from "./compose-api.ts"

export { BARS, clockText, insertAt, MAX_SECONDS }

// Speech needs little: 32 kbit/s keeps five minutes near 1.2 MB, well under the hub's 4 MB.
const BITS_PER_SECOND = 32_000
const MIME_ORDER = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]

export type Phase = DictationPhase

// The first recording type the browser can make: webm in Chrome and Firefox, mp4 in Safari.
export function pickMime(isSupported: (type: string) => boolean): string | undefined {
  return MIME_ORDER.find((type) => isSupported(type))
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

const WORDS = {
  unsupported: "This browser cannot record audio. Use the keyboard's dictation key.",
  blocked:
    "The microphone is blocked. Allow it in the browser's site settings, or use the keyboard's dictation key.",
  missing: "No microphone was found. Use the keyboard's dictation key.",
}

// The browser's microphone, as the core's `mic` port.
function browserMic(env: DictationEnv, Recorder: RecorderClass) {
  return async (interrupted: () => void): Promise<Take<Blob>> => {
    const stream = await env.getUserMedia()
    const type = pickMime((t) => Recorder.isTypeSupported?.(t) ?? false)
    const rec = new Recorder(stream, {
      ...(type ? { mimeType: type } : {}),
      audioBitsPerSecond: BITS_PER_SECOND,
    })
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    // The microphone was taken away (a call, another app): keep what was said.
    for (const track of stream.getTracks()) {
      track.addEventListener("ended", interrupted)
      track.addEventListener("mute", interrupted)
    }
    let meter = env.meter(stream)
    const release = () => {
      meter?.close()
      meter = null
      for (const track of stream.getTracks()) track.stop()
    }
    rec.onstop = interrupted
    rec.start(1000)
    return {
      level: () => meter?.read() ?? 0,
      stop: () =>
        new Promise((done) => {
          const finish = () => {
            release()
            const mime = rec.mimeType || chunks[0]?.type || "audio/webm"
            const audio = new Blob(chunks, { type: mime })
            done(audio.size === 0 ? null : { audio, mime })
          }
          rec.onstop = finish
          if (rec.state === "inactive") finish()
          else rec.stop()
        }),
      discard() {
        rec.onstop = null
        if (rec.state !== "inactive") rec.stop()
        release()
      },
    }
  }
}

export function createDictation(options: {
  onText: (text: string, send: boolean) => void
  env?: Partial<DictationEnv>
}) {
  const env = { ...browserEnv(), ...options.env }
  const core = createDictationCore<Blob>({
    mic: env.Recorder ? browserMic(env, env.Recorder) : undefined,
    words: WORDS,
    transcribe: ({ audio, mime, seconds }, signal) =>
      env.transcribe({ blob: audio, mime, seconds }, signal),
    now: env.now,
    repeat: env.repeat,
    online: env.online,
    onText: options.onText,
  })
  const [state, setState] = createSignal(core.getSnapshot())
  onCleanup(core.subscribe(() => setState(() => core.getSnapshot())))

  // Leaving the page or the network coming back.
  const onHidden = () => {
    if (typeof document !== "undefined" && document.hidden) {
      core.stop("Recording stopped when you left.")
    }
  }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onHidden)
  if (typeof window !== "undefined") window.addEventListener("online", core.reconnected)
  onCleanup(() => {
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onHidden)
    if (typeof window !== "undefined") window.removeEventListener("online", core.reconnected)
    core.dispose()
  })

  return {
    phase: () => state().phase,
    seconds: () => state().seconds,
    levels: () => state().levels,
    message: () => state().message,
    notice: () => state().notice,
    sendNext: () => state().sendNext,
    start: core.start,
    stop: () => core.stop(),
    send: core.send,
    cancel: core.cancel,
    retry: core.retry,
    discard: core.discard,
    clearNotice: core.clearNotice,
    hasClip: core.hasClip,
  }
}

export type Dictation = ReturnType<typeof createDictation>
