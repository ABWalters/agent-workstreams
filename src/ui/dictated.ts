// Dictation into a text box: the transcript goes in at the caret, marked so one tap takes it out
// again, and a one-time hint points at the keyboard's own dictation key for short answers.
import { createSignal } from "solid-js"
import { createDictation, type Dictation, type DictationEnv, insertAt } from "./dictation.ts"

const HINT_KEY = "threadwrangler:dictation-hint"

export type Field = HTMLInputElement | HTMLTextAreaElement

export function dictateInto(box: {
  el: () => Field | undefined
  get: () => string
  set: (value: string) => void
  // The composer's normal send, where it has one.
  send?: () => void
  env?: Partial<DictationEnv>
}) {
  const [before, setBefore] = createSignal<string | null>(null)
  const [hint, setHint] = createSignal(false)
  const dictation: Dictation = createDictation({
    env: box.env,
    onText: (text, send) => {
      const field = box.el()
      const value = box.get()
      // Sending: the words go after what was typed, and the composer sends it as usual. If it
      // cannot (a picture still uploading, nobody to send to), the text stays in the box.
      if (send) {
        setBefore(null)
        box.set(insertAt(value, value.length, value.length, text).value)
        box.send?.()
        return
      }
      const start = field?.selectionStart ?? value.length
      const end = field?.selectionEnd ?? value.length
      const next = insertAt(value, start, end, text)
      setBefore(value)
      box.set(next.value)
      queueMicrotask(() => {
        field?.focus()
        field?.setSelectionRange(next.caret, next.caret)
      })
      try {
        if (!localStorage.getItem(HINT_KEY)) {
          localStorage.setItem(HINT_KEY, "1")
          setHint(true)
        }
      } catch {
        // No storage: the hint just shows again next time.
      }
    },
  })
  return {
    dictation,
    // Whether a transcript was just inserted, and the one-time hint.
    inserted: () => before() !== null,
    hint,
    // Takes the inserted text out again. The recording was already used up.
    undo: () => {
      const previous = before()
      if (previous === null) return
      box.set(previous)
      setBefore(null)
    },
    settle: () => {
      setBefore(null)
      setHint(false)
    },
  }
}

export type Dictated = ReturnType<typeof dictateInto>
