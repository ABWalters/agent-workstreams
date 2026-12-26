// Spoken words whose place closed before they arrived: a web page's comment box, or your own answer
// after you chose something else. Words only ever go into their own place while it is open. Until
// then they are held here with their recording, for the reply bar to show.
import { createStore } from "./store.ts"
import type { VoiceRecording } from "./voice.ts"

export type HeldWords = {
  id: string
  // The recording's key, which names its place.
  key: string
  // What it was for, in words.
  label: string
  recording: VoiceRecording
  // Null until the recording is written down.
  words: string | null
}

export function createHeldWords() {
  const store = createStore<{ held: HeldWords[] }>({ held: [] })
  const list = () => store.getSnapshot().held
  const places = new Map<string, (words: string) => void>()
  const stops = new Map<string, () => void>()
  let next = 0

  const find = (id: string) => list().find((h) => h.id === id)
  const drop = (id: string) => {
    stops.get(id)?.()
    stops.delete(id)
    store.set({ held: list().filter((h) => h.id !== id) })
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    // Takes over a recording: stops it if it still runs.
    hold(key: string, label: string, recording: VoiceRecording) {
      const id = `h${++next}`
      recording.listen((words) => {
        const into = places.get(key)
        if (into) {
          drop(id)
          into(words)
        } else store.set({ held: list().map((h) => (h.id === id ? { ...h, words } : h)) })
      })
      // What is shown follows the recording.
      stops.set(
        id,
        recording.subscribe(() => store.set({ held: [...list()] })),
      )
      store.set({ held: [...list(), { id, key, label, recording, words: null }] })
      recording.stop()
    },
    // A place is open: it gets what was held for it. Returns the close.
    open(key: string, into: (words: string) => void) {
      places.set(key, into)
      for (const h of list().filter((h) => h.key === key && h.words !== null)) {
        drop(h.id)
        into(h.words as string)
      }
      return () => {
        if (places.get(key) === into) places.delete(key)
      }
    },
    discard(id: string) {
      find(id)?.recording.discard()
      drop(id)
    },
  }
}

export type HeldWordsStore = ReturnType<typeof createHeldWords>
