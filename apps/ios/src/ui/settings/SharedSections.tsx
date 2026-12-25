// Voice to text and the agents' timings: kept by the hub, the same on every device.
import type { SettingsPatch, SettingsResponse } from "@threadwrangler/contract"
import {
  NUDGE_CHOICES,
  sayLanguages,
  sayTidyDays,
  sayTidyHours,
  TIDY_NUDGE_CHOICES,
  TIDY_SILENT_CHOICES,
  TIDY_UNREAD_CHOICES,
  UNDO_CHOICES,
} from "@threadwrangler/core"
import { Alert, Linking } from "react-native"
import { choose } from "./choose.ts"
import { Row, Section } from "./pieces.tsx"
import type { Device } from "./useDevice.ts"

const KEY = { saved: "Set", server: "Set on the server", none: "Not set" }
const MIC = { granted: "Allowed by iOS", denied: "Blocked", undetermined: "Not asked yet" }

export function SharedSections(props: {
  data: SettingsResponse
  device: Device
  name: string
  off: boolean
  save: (patch: SettingsPatch) => Promise<boolean>
  openKey: () => void
  openLanguages: () => void
  askMic: () => void
}) {
  const { data, device, save } = props
  const { settings, voiceKey } = data
  const model = () =>
    choose("Model", [
      [
        `${data.defaultModel} (the server’s default)`,
        () => void save({ model: data.defaultModel }),
      ],
      [
        "Another model…",
        () =>
          Alert.prompt("Model", "Type its name as OpenAI writes it.", (name) => {
            if (name.trim()) void save({ model: name.trim() })
          }),
      ],
    ])
  const nudge = () =>
    choose(
      "Offer a nudge after",
      NUDGE_CHOICES.map((m) => [`${m} minutes`, () => void save({ nudgeMinutes: m })]),
    )
  const pick =
    (
      key: "tidyUnreadDays" | "tidyNudgeHours" | "tidySilentDays",
      title: string,
      list: number[],
      say: (n: number) => string,
    ) =>
    () =>
      choose(
        title,
        list.map((n) => [say(n), () => void save({ [key]: n })]),
      )
  const undo = () =>
    choose(
      "Undo a send for",
      UNDO_CHOICES.map((s) => [`${s} seconds`, () => void save({ undoSeconds: s })]),
    )
  return (
    <>
      <Section title="Voice" note="to text" off={props.off}>
        <Row
          label="OpenAI key"
          {...(voiceKey.changedAt
            ? {
                note: `Changed ${new Date(voiceKey.changedAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })}`,
              }
            : {})}
          value={KEY[voiceKey.source]}
          onPress={props.openKey}
        />
        <Row
          label="Languages you speak"
          value={sayLanguages(settings.languages)}
          onPress={props.openLanguages}
        />
        <Row label="Model" value={settings.model} onPress={model} />
        <Row
          label="Microphone"
          note={`${props.name} permission`}
          value={MIC[device.mic]}
          {...(device.mic === "granted"
            ? {}
            : {
                onPress: device.mic === "denied" ? () => void Linking.openSettings() : props.askMic,
              })}
        />
      </Section>
      <Section title="Tidy up" off={props.off}>
        <Row
          label="Archive finished ones I have read"
          note="When you leave the page"
          value={settings.tidyRead ? "On" : "Off"}
          onPress={() => void save({ tidyRead: !settings.tidyRead })}
        />
        <Row
          label="Archive unread finished ones after"
          value={sayTidyDays(settings.tidyUnreadDays)}
          onPress={pick("tidyUnreadDays", "Archive after", TIDY_UNREAD_CHOICES, sayTidyDays)}
        />
        <Row
          label="Nudge a quiet agent after"
          note="At most twice, never while quiet"
          value={sayTidyHours(settings.tidyNudgeHours)}
          onPress={pick("tidyNudgeHours", "Nudge after", TIDY_NUDGE_CHOICES, sayTidyHours)}
        />
        <Row
          label="Archive a silent one after"
          note="Since the last nudge, or a gone session"
          value={sayTidyDays(settings.tidySilentDays)}
          onPress={pick("tidySilentDays", "Archive after", TIDY_SILENT_CHOICES, sayTidyDays)}
        />
      </Section>
      <Section title="Agents" off={props.off}>
        <Row
          label="Offer a nudge after"
          note="When an agent has gone quiet"
          value={`${settings.nudgeMinutes} minutes`}
          onPress={nudge}
        />
        <Row
          label="Undo a send for"
          note="Before the agent gets it"
          value={`${settings.undoSeconds} seconds`}
          onPress={undo}
        />
      </Section>
    </>
  )
}
