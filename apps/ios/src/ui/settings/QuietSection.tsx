// Quiet days and hours, what happens when they end, and whose clock they follow.
import type { Settings, SettingsPatch } from "@threadwrangler/contract"
import { sayDays, sayWindow, weekLine, zoneName } from "@threadwrangler/core"
import { StyleSheet, View } from "react-native"
import { T } from "../kit.tsx"
import { color, pt } from "../theme.ts"
import { choose } from "./choose.ts"
import { Days, Row, Section, styles, WeekLine } from "./pieces.tsx"

const MAX_WINDOWS = 10

export function QuietSection(props: {
  settings: Settings
  now: number
  name: string
  off: boolean
  save: (patch: SettingsPatch) => Promise<boolean>
  edit: (window: number) => void
  // Where it applies, after the heading.
  where: string
}) {
  const { settings, save, name } = props
  const week = weekLine(settings, props.now)
  const days = settings.quietDays.length ? sayDays(settings.quietDays) : "none. Tap a day."
  const add = async () => {
    const window = { days: [0, 1, 2, 3, 4], from: 12 * 60, to: 13 * 60 }
    const at = settings.windows.length
    if (await save({ windows: [...settings.windows, window] })) props.edit(at)
  }
  const after = () =>
    choose(
      "When quiet ends",
      [
        ["One summary", () => void save({ after: "summary" })],
        ["Nothing", () => void save({ after: "nothing" })],
      ],
      "One summary counts only what still needs you. With Nothing, it waits on Home.",
    )
  const zone = () =>
    choose("Time zone", [
      [
        `Follow my ${name}`,
        () =>
          void save({
            zoneMode: "auto",
            deviceZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
      ],
      [`Always ${zoneName(settings.zone)}`, () => void save({ zoneMode: "fixed" })],
    ])
  return (
    <Section title="Quiet" note={props.where} off={props.off}>
      <View style={local.week}>
        <WeekLine quiet={week.quiet} now={week.now} />
        <Days
          picked={settings.quietDays}
          what=", quiet all day"
          onChange={(quietDays) => void save({ quietDays })}
        />
        <T style={styles.meta}>
          <T style={local.bold}>Quiet days:</T> {days} Dark is quiet.
        </T>
      </View>
      {settings.windows.map((w, i) => (
        <Row
          // biome-ignore lint/suspicious/noArrayIndexKey: windows have no id; order is their name
          key={i}
          label={sayWindow(w)}
          note={sayDays(w.days)}
          onPress={() => props.edit(i)}
        />
      ))}
      {settings.windows.length < MAX_WINDOWS && (
        <Row label="Add quiet hours" value="＋" onPress={() => void add()} />
      )}
      <Row
        label="When quiet ends"
        value={settings.after === "summary" ? "One summary" : "Nothing"}
        onPress={after}
      />
      <Row
        label="Time zone"
        note={settings.zoneMode === "auto" ? `Follows this ${name}` : "Fixed"}
        value={zoneName(settings.zone)}
        onPress={zone}
      />
    </Section>
  )
}

const local = StyleSheet.create({
  week: {
    paddingTop: 6,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  bold: { fontSize: pt(13) },
})
