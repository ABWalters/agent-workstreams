// Spoken comments still being written down. Each keeps its recording and shows under what it is
// about; when the words arrive it becomes a pending comment like any other. None is ever sent by
// itself.

import { insertAt } from "./dictation.ts"
import type { Compose } from "./draft-shapes.ts"
import type { DraftStore } from "./drafts.ts"
import { createStore } from "./store.ts"
import type { VoiceRecording } from "./voice.ts"

export type VoiceNote = {
  id: string
  // Where it goes, with anything typed or attached before the recording.
  place: Compose
  recording: VoiceRecording
}

// Not done for: its words are on their way.
const writing = (note: VoiceNote) =>
  ["recording", "transcribing"].includes(note.recording.getSnapshot().phase)

export function createVoiceNotes(drafts: Pick<DraftStore, "addSpoken">) {
  const store = createStore<{ notes: VoiceNote[]; writing: number }>({ notes: [], writing: 0 })
  const list = () => store.getSnapshot().notes
  const show = (notes: VoiceNote[]) => store.set({ notes, writing: notes.filter(writing).length })
  const stops = new Map<string, () => void>()
  let next = 0

  const drop = (id: string) => {
    stops.get(id)?.()
    stops.delete(id)
    show(list().filter((n) => n.id !== id))
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    // Takes over a recording: stops it if it still runs.
    add(place: Compose, recording: VoiceRecording) {
      const id = `v${++next}`
      recording.listen((words) => {
        const to = place.text.length
        drafts.addSpoken(place, insertAt(place.text, to, to, words).value.trim())
        drop(id)
      })
      let phase = recording.getSnapshot().phase
      stops.set(
        id,
        recording.subscribe(() => {
          const now = recording.getSnapshot().phase
          if (now === phase) return
          phase = now
          show(list())
        }),
      )
      show([...list(), { id, place, recording }])
      recording.stop()
    },
    remove(id: string) {
      list()
        .find((n) => n.id === id)
        ?.recording.discard()
      drop(id)
    },
    // Resolves once none is being written: false if one of those could not be.
    settled(): Promise<boolean> {
      const waited = list().filter(writing)
      return new Promise((resolve) => {
        // A recording reads as done just before its words land, so wait for the note to go.
        const check = () => {
          const left = waited.filter((n) => list().includes(n))
          const stuck = left.every((n) =>
            ["failed", "offline"].includes(n.recording.getSnapshot().phase),
          )
          if (!stuck) return false
          resolve(left.length === 0)
          return true
        }
        if (check()) return
        const stop = store.subscribe(() => {
          if (check()) stop()
        })
      })
    },
  }
}

export type VoiceNotes = ReturnType<typeof createVoiceNotes>
