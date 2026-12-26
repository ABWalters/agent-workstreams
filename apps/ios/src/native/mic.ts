// The phone's microphone as the core's `mic` port: a small mono AAC take, read back as base64.
// A take has its own recorder, so it lives as long as its recording, not as long as a view.
import type { Take } from "@threadwrangler/core"
import { AudioModule, RecordingPresets, setAudioModeAsync } from "expo-audio"
import { File } from "expo-file-system"

// Speech needs little: 32 kbit/s keeps five minutes near 1.2 MB, well under the hub's 4 MB.
const { ios, android: _android, web: _web, ...shared } = RecordingPresets.HIGH_QUALITY
const OPTIONS = {
  ...shared,
  ...ios,
  numberOfChannels: 1,
  bitRate: 32_000,
  isMeteringEnabled: true,
}

// Takes still recording: sound goes back to the speaker after the last.
let live = 0

export async function openMic(): Promise<Take<string>> {
  const permission = await AudioModule.requestRecordingPermissionsAsync()
  if (!permission.granted) {
    throw Object.assign(new Error("not allowed"), { name: "NotAllowedError" })
  }
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
  const recorder = new AudioModule.AudioRecorder(OPTIONS)
  await recorder.prepareToRecordAsync()
  recorder.record()
  live++
  const end = async () => {
    await recorder.stop()
    live--
    if (live === 0) await setAudioModeAsync({ allowsRecording: false })
  }
  return {
    // Decibels below full scale, as a level from 0 to 1.
    level: () => Math.max(0, Math.min(1, ((recorder.getStatus().metering ?? -50) + 50) / 50)),
    async stop() {
      await end()
      const uri = recorder.uri
      recorder.release()
      if (!uri) return null
      const audio = await new File(uri).base64()
      return audio ? { audio, mime: "audio/m4a" } : null
    },
    discard: () =>
      void end()
        .then(() => recorder.release())
        .catch(() => {}),
  }
}
