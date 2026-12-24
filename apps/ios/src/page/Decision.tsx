// A settled question: the answer as the headline, who settled it and when, and where it stands.
// Several on one page are a compact list.
import type { TreeNode } from "@status-hub/contract"
import {
  type DecisionProps,
  type DecisionState,
  decisionState,
  decisionsOf,
} from "@status-hub/core"
import type { ReactNode } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { card } from "./card.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

const BAR: Record<DecisionState, string> = {
  agent: color.agent,
  acted: color.done,
  superseded: color.borderStrong,
}

const when = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function Decision({ d, children }: { d: DecisionProps; children: ReactNode }) {
  const { link } = usePage()
  const state = decisionState(d)
  const word =
    state === "superseded"
      ? `Superseded by ${d.supersededBy}`
      : state === "acted"
        ? "Acted on"
        : "With agent · not acted on yet"
  return (
    <View style={[card.box, styles.box, { borderLeftColor: BAR[state] }]}>
      <T style={[type.small, type.muted]}>
        <T style={[type.small, type.bold]}>✓ Decided </T>
        {d.question}
      </T>
      <View style={state === "superseded" && styles.faded}>{children}</View>
      {d.reason ? <T style={[type.body, type.muted]}>{d.reason}</T> : null}
      <T style={[type.small, type.muted]}>
        <T style={[type.small, type.bold]}>{d.by}</T> · {when(d.at)}
      </T>
      <View style={card.head}>
        <T style={[type.caption, type.muted]}>{word}</T>
        {state === "acted" && d.actedOn ? (
          <Pressable accessibilityRole="link" onPress={() => link(d.actedOn ?? "")} hitSlop={10}>
            <T style={[type.caption, type.link]}>Open</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}

export function Decisions({ node }: { node: TreeNode }) {
  const items = decisionsOf(node)
  return (
    <View style={card.box}>
      <View style={card.head}>
        <T style={[type.small, type.bold, card.grow]}>Decisions on this page</T>
        <T style={[type.small, type.muted]}>{items.length}</T>
      </View>
      {items.map((d, i) => {
        const state = decisionState(d)
        const icon =
          state === "agent" ? "clock" : state === "acted" ? "checkmark.circle" : "arrow.uturn.right"
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a list keeps its order
          <View key={i} style={styles.row}>
            <View style={card.head}>
              <T
                numberOfLines={1}
                style={[type.strong, card.grow, state === "superseded" && type.struck]}
              >
                {d.answer}
              </T>
              <Icon name={icon} size={14} tint={BAR[state]} />
            </View>
            <T numberOfLines={1} style={[type.caption, type.muted]}>
              {d.question} · {d.by} {when(d.at)}
            </T>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { borderLeftWidth: 4 },
  faded: { opacity: 0.5 },
  row: { paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
})
