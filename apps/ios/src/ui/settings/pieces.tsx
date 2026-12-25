// The rows, sections and week line Settings is made of.
import { DAY_NAMES } from "@threadwrangler/core"
import type { ReactNode } from "react"
import { Pressable, StyleSheet, Switch, View } from "react-native"
import { Icon, T } from "../kit.tsx"
import { ServerBadge } from "../ServerBadge.tsx"
import { color, font } from "../theme.ts"

export function Section(props: {
  title: string
  note?: string
  off?: boolean
  children: ReactNode
}) {
  return (
    <View style={styles.section}>
      <T accessibilityRole="header" style={styles.heading}>
        {props.title}
        {props.note ? <T style={styles.headingNote}> {props.note}</T> : null}
      </T>
      <View pointerEvents={props.off ? "none" : "auto"} style={props.off && styles.off}>
        {props.children}
      </View>
    </View>
  )
}

function Label({ label, note, ink }: { label: string; note?: string; ink?: string }) {
  return (
    <View style={styles.grow}>
      <T style={[styles.label, ink ? { color: ink } : null]}>{label}</T>
      {note ? <T style={styles.meta}>{note}</T> : null}
    </View>
  )
}

export function Row(props: {
  label: string
  // A server, drawn by its badge where the label would be.
  server?: string
  note?: string
  value?: string
  onPress?: () => void
  danger?: boolean
  // A button of its own at the end of the row.
  action?: { label: string; onPress: () => void }
}) {
  return (
    <Pressable
      accessibilityRole={props.onPress ? "button" : undefined}
      disabled={!props.onPress}
      onPress={props.onPress}
      style={styles.row}
    >
      {props.server ? (
        <View style={styles.grow}>
          <View style={styles.server}>
            <ServerBadge server={props.server} size="row" full />
          </View>
          {props.note ? <T style={[styles.meta, styles.under]}>{props.note}</T> : null}
        </View>
      ) : (
        <Label
          label={props.label}
          {...(props.note ? { note: props.note } : {})}
          {...(props.danger ? { ink: color.destructive } : {})}
        />
      )}
      {props.value ? <T style={styles.value}>{props.value}</T> : null}
      {props.action ? (
        <Pressable accessibilityRole="button" onPress={props.action.onPress} hitSlop={12}>
          <T style={styles.action}>{props.action.label}</T>
        </Pressable>
      ) : null}
      {props.onPress && !props.danger && !props.action ? (
        <Icon name="chevron.right" size={13} tint={color.mutedForeground} />
      ) : null}
    </Pressable>
  )
}

export function SwitchRow(props: {
  label: string
  note?: string
  on: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
}) {
  return (
    <View style={styles.row}>
      <Label label={props.label} {...(props.note ? { note: props.note } : {})} />
      <Switch
        accessibilityLabel={props.label}
        value={props.on}
        disabled={props.disabled ?? false}
        onValueChange={props.onChange}
        trackColor={{ true: color.primary, false: color.borderStrong }}
      />
    </View>
  )
}

export function CheckRow(props: {
  label: string
  note?: string
  on: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.on }}
      onPress={props.onPress}
      style={styles.row}
    >
      <Label label={props.label} {...(props.note ? { note: props.note } : {})} />
      {props.on ? <Icon name="checkmark" size={17} /> : null}
    </Pressable>
  )
}

export function Days(props: {
  picked: number[]
  what: string
  onChange: (days: number[]) => void
}) {
  return (
    <View style={styles.days}>
      {DAY_NAMES.map((name, day) => {
        const on = props.picked.includes(day)
        return (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={`${name}${props.what}`}
            accessibilityState={{ selected: on }}
            onPress={() =>
              props.onChange(
                on ? props.picked.filter((d) => d !== day) : [...props.picked, day].sort(),
              )
            }
            style={[styles.day, on && styles.dayOn]}
          >
            <T style={[styles.label, on && { color: color.onPrimary }]}>{name[0]}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

const pct = (part: number) => `${part * 100}%` as const

// The week, Monday to Sunday: dark is quiet, the arrow is now.
export function WeekLine({ quiet, now }: { quiet: [number, number][]; now: number }) {
  return (
    <View accessible accessibilityLabel="Your week. Quiet times are dark.">
      <T style={[styles.now, { left: pct(now) }]}>▼</T>
      <View style={styles.week}>
        {quiet.map(([from, to]) => (
          <View key={from} style={[styles.dark, { left: pct(from), width: pct(to - from) }]} />
        ))}
        {[1, 2, 3, 4, 5, 6].map((day) => (
          <View key={day} style={[styles.tick, { left: pct(day / 7) }]} />
        ))}
      </View>
    </View>
  )
}

export const styles = StyleSheet.create({
  section: { marginTop: 30 },
  heading: { fontFamily: font.serifMedium, fontSize: 21, marginBottom: 4 },
  headingNote: { fontFamily: font.serifMedium, fontSize: 21, color: color.mutedForeground },
  off: { opacity: 0.45 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 58,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  grow: { flex: 1 },
  server: { flexDirection: "row" },
  // In line with the name, past the sign.
  under: { marginLeft: 32 },
  action: { fontFamily: font.bold },
  label: { fontFamily: font.medium },
  meta: { fontSize: 13, color: color.mutedForeground },
  value: { color: color.mutedForeground, maxWidth: 190 },
  days: { flexDirection: "row", justifyContent: "space-between", marginVertical: 10 },
  day: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
  dayOn: { backgroundColor: color.primary, borderColor: color.primary },
  week: { height: 16, borderRadius: 5, overflow: "hidden", backgroundColor: color.muted },
  dark: { position: "absolute", top: 0, bottom: 0, backgroundColor: color.primary },
  tick: { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: color.background },
  now: { fontSize: 10, marginLeft: -5, width: 12 },
})
