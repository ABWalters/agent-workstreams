// A view on one of the server's recordings. Closing the view stops a take; the recording stays.
import { type VoiceViewInput, voiceView } from "@threadwrangler/core"
import { useEffect, useMemo, useSyncExternalStore } from "react"
import { Keyboard } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"

export function useDictation(key: string, onText: (text: string, send: boolean) => void) {
  const { voice, settings, hosted } = useHub()
  const dictation = useMemo(() => voice.at(key), [voice, key])
  dictation.listen(onText)
  const state = useSyncExternalStore(dictation.subscribe, dictation.getSnapshot)
  useEffect(() => () => dictation.stop(), [dictation])
  useEffect(() => {
    if (!hosted) void settings.load()
  }, [settings, hosted])
  const noKey = useStore(settings).data?.voiceKey.source === "none"
  const start = () => {
    // So what is being talked about can be seen.
    Keyboard.dismiss()
    dictation.start()
  }
  const view = (undo: boolean, then?: "send" | "add") => {
    const input: VoiceViewInput = { ...state, clip: dictation.hasClip(), undo, noKey }
    return voiceView(input, then)
  }
  return { dictation, state, start, view }
}

export type Dictating = ReturnType<typeof useDictation>
