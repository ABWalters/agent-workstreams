// The core's dictation over the phone's microphone and the hub's transcriber.
import { createDictationCore } from "@threadwrangler/core"
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react"
import { AppState } from "react-native"
import { useMic } from "../native/mic.ts"
import { useHub } from "../ui/hub.tsx"

const SETTINGS = "Allow it in Settings, or use the keyboard's dictation key."
const WORDS = {
  unsupported: "This device cannot record audio. Use the keyboard's dictation key.",
  blocked: `The microphone is blocked. ${SETTINGS}`,
  missing: "No microphone was found. Use the keyboard's dictation key.",
}

export function useDictation(onText: (text: string, send: boolean) => void) {
  const { ports } = useHub()
  const mic = useMic()
  const insert = useRef(onText)
  insert.current = onText
  const dictation = useMemo(
    () =>
      createDictationCore<string>({
        mic,
        words: WORDS,
        transcribe: ({ audio, mime, seconds }, signal) =>
          ports.transport.transcribe({ audio, mime, seconds }, signal),
        now: Date.now,
        repeat: (fn, ms) => {
          const timer = setInterval(fn, ms)
          return () => clearInterval(timer)
        },
        online: () => true,
        onText: (text, send) => insert.current(text, send),
      }),
    [mic, ports],
  )
  useEffect(() => {
    const listening = AppState.addEventListener("change", (state) => {
      if (state === "background") dictation.stop("Recording stopped when you left.")
      if (state === "active") dictation.reconnected()
    })
    return () => {
      listening.remove()
      dictation.dispose()
    }
  }, [dictation])
  const state = useSyncExternalStore(dictation.subscribe, dictation.getSnapshot)
  const toggle = () => (state.phase === "recording" ? dictation.stop() : dictation.start())
  return { dictation, state, toggle }
}

export type Dictating = ReturnType<typeof useDictation>
