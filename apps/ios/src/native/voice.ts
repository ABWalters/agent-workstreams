// One server's recordings, over the phone's microphone and that server's transcriber.
import { createFloor, createVoice, type TransportPort } from "@threadwrangler/core"
import { openMic } from "./mic.ts"

const WORDS = {
  unsupported: "This device cannot record audio. The keyboard’s own mic key still works.",
  blocked: "The microphone is off for this app. The keyboard’s own mic key still works.",
  missing: "No microphone was found. The keyboard’s own mic key still works.",
}

// A phone has one microphone, whichever server is being spoken to.
const floor = createFloor()

export const createPhoneVoice = (transport: Pick<TransportPort, "transcribe">) =>
  createVoice<string>(
    {
      mic: openMic,
      words: WORDS,
      transcribe: ({ audio, mime, seconds }, signal) =>
        transport.transcribe({ audio, mime, seconds }, signal),
      now: Date.now,
      repeat: (fn, ms) => {
        const timer = setInterval(fn, ms)
        return () => clearInterval(timer)
      },
      // A request that cannot get out says so itself.
      online: () => true,
    },
    floor,
  )
