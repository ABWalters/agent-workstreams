// What a row with a microphone shows while there is a recording, or a reason there cannot be one.
import { type DictationPhase, MAX_SECONDS } from "./dictation.ts"

export type VoiceMode = "idle" | "recording" | "writing" | "sending" | "kept"

export type VoiceLineAct = "undo" | "settings" | "key"

export type VoiceLine = {
  words: string
  bad?: boolean
  act?: VoiceLineAct
}

export type VoiceViewInput = {
  phase: DictationPhase
  seconds: number
  message: string | null
  notice: string | null
  sendNext: boolean
  // A recording is held.
  clip: boolean
  // Dictated words can still be taken out.
  undo: boolean
  // The server has no voice key.
  noKey: boolean
}

// What to press once the words are in: the composer sends, a comment is added.
export function voiceView(v: VoiceViewInput, then: "send" | "add" = "send") {
  const mode: VoiceMode =
    v.phase === "recording"
      ? "recording"
      : v.phase === "transcribing"
        ? v.sendNext
          ? "sending"
          : "writing"
        : v.clip && (v.phase === "failed" || v.phase === "offline")
          ? "kept"
          : "idle"
  // The mic is shown struck through, and cannot record.
  const mic: "on" | "off" | "nokey" = v.phase === "blocked" ? "off" : v.noKey ? "nokey" : "on"
  return { mode, mic, line: line(v, mode, mic, then) }
}

function line(
  v: VoiceViewInput,
  mode: VoiceMode,
  mic: "on" | "off" | "nokey",
  then: "send" | "add",
): VoiceLine | null {
  if (mode === "recording") {
    const left = Math.ceil(MAX_SECONDS - v.seconds)
    return left <= 60
      ? { words: `${Math.max(0, left)} s left. Then it stops and becomes text.` }
      : null
  }
  if (mode === "writing" || mode === "sending") return null
  if (v.phase === "offline") {
    return { words: "You are offline. Your recording is kept and becomes text when you are back." }
  }
  if (v.phase === "failed") {
    // The server's usual words for a failed try say less than these.
    const usual = v.message?.startsWith("The speech service could not")
    const words = v.message?.startsWith("Nothing was heard")
      ? "No words were heard. Your recording is kept."
      : usual || !v.message
        ? "Could not turn this into text. Your recording is kept."
        : v.message
    return { words, bad: true }
  }
  if (v.phase === "blocked") {
    return { words: v.message ?? "", act: "settings" }
  }
  if (v.undo) {
    const check = `Check the words, then ${then}`
    return { words: v.notice ? `${v.notice} ${check}` : check, act: "undo" }
  }
  if (mic === "nokey") {
    return {
      words: "This server cannot write speech down yet. It needs a voice key.",
      act: "key",
    }
  }
  return null
}
