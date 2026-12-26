// The recordings of one server. A recording belongs to what it is for (the reply, a comment, an
// answer), not to the view that started it, so closing a view never loses one. It is kept until it
// becomes text, is discarded, or the app closes. Only one take records at a time, and the server
// turns one into text at a time, so the others queue.
import { createDictationCore, type DictationPorts } from "./dictation.ts"

// The keys recordings are kept under.
export const voiceKeys = {
  reply: (thread: string) => `reply:${thread}`,
  comment: (thread: string, box: string) => `comment:${thread}:${box}`,
  answer: (thread: string, answer: string) => `answer:${thread}:${answer}`,
  start: "start",
}

export type VoiceSink = (text: string, send: boolean) => void

// Who is recording. Shared between servers: a phone has one microphone.
export function createFloor() {
  let held: (() => void) | null = null
  return {
    take(stop: () => void) {
      if (held !== stop) held?.()
      held = stop
    },
  }
}
export type Floor = ReturnType<typeof createFloor>

// How often a recording made offline is tried again.
export const RETRY_MS = 5000

export function createVoice<Audio>(
  ports: Omit<DictationPorts<Audio>, "onText">,
  floor: Floor = createFloor(),
) {
  let line: Promise<unknown> = Promise.resolve()
  const transcribe: DictationPorts<Audio>["transcribe"] = (clip, signal) => {
    const mine = line.then(() => {
      if (signal.aborted) throw new Error("cancelled")
      return ports.transcribe(clip, signal)
    })
    line = mine.catch(() => {})
    // Cancelled while it still waits its turn: it is over at once.
    const cancelled = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("cancelled")), { once: true })
    })
    return Promise.race([mine, cancelled])
  }

  const make = () => {
    const to: { sink: VoiceSink } = { sink: () => {} }
    const core = createDictationCore<Audio>({
      ...ports,
      transcribe,
      onText: (text, send) => to.sink(text, send),
    })
    const stop = () => core.stop()
    const entry = {
      ...core,
      // Where the words go.
      listen(sink: VoiceSink) {
        to.sink = sink
      },
      // A take that holds a recording is not started over.
      start() {
        if (core.hasClip()) return
        floor.take(stop)
        core.start()
      },
    }
    core.subscribe(() => watch())
    return entry
  }
  type Recording = ReturnType<typeof make>

  const entries = new Map<string, Recording>()
  const all = new Set<Recording>()
  let stopRetries: (() => void) | null = null
  // Retries run only while something waits for the network.
  const watch = () => {
    const offline = [...all].filter((r) => r.getSnapshot().phase === "offline")
    if (offline.length && !stopRetries) {
      stopRetries = ports.repeat(() => {
        for (const r of all) r.reconnected()
      }, RETRY_MS)
    } else if (!offline.length && stopRetries) {
      stopRetries()
      stopRetries = null
    }
  }

  return {
    // The recording for `key`, the same one each time it is asked for.
    at(key: string): Recording {
      let found = entries.get(key)
      if (!found) {
        found = make()
        entries.set(key, found)
        all.add(found)
      }
      return found
    },
    // Hands the recording at `key` to another owner, if it holds anything; the key starts afresh.
    detach(key: string): Recording | null {
      const found = entries.get(key)
      if (!found) return null
      const { phase } = found.getSnapshot()
      if (phase !== "recording" && phase !== "transcribing" && !found.hasClip()) return null
      entries.delete(key)
      // The view that made it may still render: it no longer says where the words go.
      const listen = found.listen
      found.listen = () => {}
      return { ...found, listen }
    },
    // The app is put away: what is recording stops and becomes text.
    interrupted(reason: string) {
      for (const r of all) r.stop(reason)
    },
    // The app is in front again: the network or the microphone's permission may be back.
    returned() {
      for (const r of all) {
        if (r.getSnapshot().phase === "blocked") r.discard()
        r.reconnected()
      }
    },
  }
}

export type Voice<Audio = unknown> = ReturnType<typeof createVoice<Audio>>
export type VoiceRecording = ReturnType<Voice["at"]>
