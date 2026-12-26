// The goal and milestones of a thread: the strip on a card, and the list on its page. What they
// say comes from the core (plan.ts).
import { displayStatus, type Stale, type Thread, type Turn } from "@threadwrangler/contract"
import { type PlanMark, type PlanView, planLines, planView } from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { type } from "./text.ts"

function Segments({ plan }: { plan: PlanView }) {
  return (
    <View accessible accessibilityLabel={plan.label} style={styles.segments}>
      {plan.marks.map((mark, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are places in a fixed row
        <View key={i} style={[styles.segment, styles[mark]]} />
      ))}
    </View>
  )
}

export function PlanStrip({ plan }: { plan: PlanView }) {
  return (
    <View style={styles.strip}>
      <Segments plan={plan} />
      <T style={[type.small, type.muted]}>{plan.count}</T>
    </View>
  )
}

export function Goal({ goal }: { goal: string | undefined }) {
  if (!goal) return null
  return (
    <T style={[type.body, type.muted, styles.goal]}>
      <T style={[type.body, styles.goalWord]}>Goal</T> {goal}
    </T>
  )
}

const SAID: Record<PlanMark, string> = {
  reached: "Reached",
  now: "Under way",
  quiet: "Under way",
  you: "Waiting on you",
  ahead: "Ahead",
}

// Open while the agent works, folded to the strip while something needs the user.
export function PlanList(props: { thread: Thread; turn: Turn; stale: Stale | null }) {
  const [now, setNow] = useState(() => Date.now())
  const [chosen, setChosen] = useState<boolean | null>(null)
  const [all, setAll] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const needs = displayStatus(props.thread.state, props.turn).kind === "needs"
  const plan = planView(props.thread, { stale: props.stale, needs }, now)
  if (!plan) return null
  const open = chosen ?? !needs
  return (
    <View style={styles.plan}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${plan.label}, ${open ? "hide" : "show"} milestones`}
        onPress={() => setChosen(!open)}
        style={styles.head}
      >
        {open ? (
          <>
            <T style={type.strong}>{plan.count} reached</T>
            {!!plan.added && <T style={[type.small, type.muted]}>{plan.added}</T>}
            <T style={[type.small, styles.hide]}>Hide</T>
          </>
        ) : (
          <>
            <Segments plan={plan} />
            <T style={type.small}>{plan.count}</T>
          </>
        )}
        <Icon name={open ? "chevron.up" : "chevron.down"} size={13} />
      </Pressable>
      {open &&
        planLines(plan, all).map((line) =>
          line.kind === "more" ? (
            <Pressable
              key={line.text}
              accessibilityRole="button"
              onPress={() => setAll(true)}
              style={[styles.row, styles.more]}
            >
              <View style={styles.mark}>
                <Icon name="chevron.right" size={12} tint={color.mutedForeground} />
              </View>
              <T style={[type.body, type.muted]}>{line.text}</T>
            </Pressable>
          ) : (
            <View
              key={line.text}
              accessible
              accessibilityLabel={`${SAID[line.mark]}: ${line.text}. ${line.meta}`}
              style={styles.row}
            >
              <View style={styles.mark}>
                {line.mark === "reached" ? (
                  <Icon name="checkmark" size={14} tint={color.reached} />
                ) : (
                  <View style={[styles.dot, DOT[line.mark]]} />
                )}
              </View>
              <T
                style={[
                  type.body,
                  styles.text,
                  line.mark === "reached" || line.mark === "ahead" ? type.muted : type.bold,
                ]}
              >
                {line.text}
              </T>
              <T style={[type.small, type.muted]}>{line.meta}</T>
            </View>
          ),
        )}
    </View>
  )
}

const DOT = StyleSheet.create({
  now: { borderWidth: 7, borderColor: color.foreground },
  quiet: { borderWidth: 1.5, borderStyle: "dashed", borderColor: color.foreground },
  you: { borderWidth: 7, borderColor: color.agent },
  ahead: { borderWidth: 1.5, borderColor: color.borderStrong },
})

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  segments: { flex: 1, flexDirection: "row", alignItems: "center", gap: 3 },
  segment: { flex: 1, borderRadius: 4 },
  reached: { height: 4, backgroundColor: color.reached },
  now: { height: 8, backgroundColor: color.foreground },
  quiet: { height: 8, borderWidth: 1.5, borderColor: color.mutedForeground },
  you: { height: 8, backgroundColor: color.agent },
  ahead: { height: 4, backgroundColor: color.borderStrong },
  goal: { marginTop: 8 },
  goalWord: { fontFamily: font.bold, color: color.foreground },
  plan: { marginTop: 14 },
  head: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  hide: { marginLeft: "auto" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 7 },
  more: { minHeight: 44, alignItems: "center" },
  mark: { width: 20, height: 23, alignItems: "center", justifyContent: "center" },
  dot: { width: 14, height: 14, borderRadius: 7 },
  text: { flex: 1 },
})
