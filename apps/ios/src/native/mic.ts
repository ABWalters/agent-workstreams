// The phone's microphone as the core's `mic` port: a small mono AAC take, read back as base64.
import type { Take } from "@threadwrangler/core"
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio"
import { File } from "expo-file-system"
import { useCallback } from "react"

// Speech needs little: 32 kbit/s keeps five minutes near 1.2 MB, well under the hub's 4 MB.
const OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 32_000,
  isMeteringEnabled: true,
}

export function useMic() {
  const recorder = useAudioRecorder(OPTIONS)
  return useCallback(async (): Promise<Take<string>> => {
    const permission = await AudioModule.requestRecordingPermissionsAsync()
    if (!permission.granted) {
      throw Object.assign(new Error("not allowed"), { name: "NotAllowedError" })
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
    await recorder.prepareToRecordAsync()
    recorder.record()
    const end = async () => {
      await recorder.stop()
      // Sound goes back to the speaker.
      await setAudioModeAsync({ allowsRecording: false })
    }
    return {
      // Decibels below full scale, as a level from 0 to 1.
      level: () => Math.max(0, Math.min(1, ((recorder.getStatus().metering ?? -50) + 50) / 50)),
      async stop() {
        await end()
        if (!recorder.uri) return null
        const audio = await new File(recorder.uri).base64()
        return audio ? { audio, mime: "audio/m4a" } : null
      },
      discard: () => void end().catch(() => {}),
    }
  }, [recorder])
}
