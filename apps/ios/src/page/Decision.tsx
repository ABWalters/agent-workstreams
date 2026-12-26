// A settled question: the answer as the headline, who settled it and when, and where it stands.
// Several on one page are a compact list. Mirrors src/ui/components/Decision.tsx.
import type { TreeNode } from "@threadwrangler/contract"
import {
  type DecisionProps,
  type DecisionState,
  decisionState,
  decisionsOf,
} from "@threadwrangler/core"
import type { ReactNode } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { card } from "./card.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

// The accent is a straight bar inset from the card's rounded corners, never a border:
// a border on a rounded box bends into a crescent.
const BAR: Record<DecisionState, string> = {
  agent: color.agent,
  acted: color.done,
  superseded: color.borderStrong,
}

const DONE_SOFT = "#e9f5ee" // tone-done, the tint of an acted-on chip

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
  const state = decisionState(d)
  const superseded = state === "superseded"
  return (
    <View style={[card.box, styles.box, superseded && styles.ghost]}>
      <View style={[styles.bar, { backgroundColor: BAR[state] }]} />
      <View style={styles.head}>
        <View style={styles.label}>
          <Icon name="checkmark" size={14} />
          <T style={[type.small, type.bold]}>Decided</T>
        </View>
        <T style={[type.small, type.muted, card.grow]}>{d.question}</T>
      </View>
      <View style={[styles.answer, superseded && styles.faded]}>{children}</View>
      {d.reason ? <T style={[type.body, type.muted, styles.reason]}>{d.reason}</T> : null}
      <View style={styles.meta}>
        <T style={[type.small, type.muted]}>
          <T style={[type.small, type.bold, styles.ink]}>{d.by}</T> · {when(d.at)}
        </T>
        <Chip d={d} state={state} />
      </View>
    </View>
  )
}

function Chip({ d, state }: { d: DecisionProps; state: DecisionState }) {
  const { link } = usePage()
  if (state === "agent") {
    return (
      <View style={[styles.pill, { backgroundColor: color.agentSoft }]}>
        <Icon name="clock" size={14} tint={color.agentInk} />
        <T style={[type.caption, { color: color.agentInk }]}>With agent · not acted on yet</T>
      </View>
    )
  }
  if (state === "superseded") {
    return (
      <View style={[styles.pill, { backgroundColor: color.muted }]}>
        <Icon name="arrow.uturn.right" size={14} tint={color.mutedForeground} />
        <T style={[type.caption, type.muted]}>Superseded by {d.supersededBy}</T>
      </View>
    )
  }
  return (
    <View style={[styles.pill, { backgroundColor: DONE_SOFT }]}>
      <Icon name="checkmark.circle" size={14} tint={color.foreground} />
      <T style={[type.caption, styles.ink]}>Acted on</T>
      {d.actedOn ? (
        <>
          <T style={[type.caption, styles.ink]}>·</T>
          <Pressable accessibilityRole="link" onPress={() => link(d.actedOn ?? "")} hitSlop={10}>
            <T style={[type.caption, styles.ink, styles.underline]}>Open</T>
          </Pressable>
        </>
      ) : null}
    </View>
  )
}

export function Decisions({ node }: { node: TreeNode }) {
  const items = decisionsOf(node)
  return (
    <View style={[card.box, styles.list]}>
      <View style={[card.head, styles.listHead]}>
        <T style={[type.small, type.bold, card.grow]}>Decisions on this page</T>
        <T style={[type.small, type.muted]}>{items.length}</T>
      </View>
      {items.map((d, i) => {
        const state = decisionState(d)
        const icon =
          state === "agent" ? "clock" : state === "acted" ? "checkmark.circle" : "arrow.uturn.right"
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a list keeps its order
          <View key={i} style={[styles.row, i > 0 && styles.rowRule]}>
            <View style={styles.head}>
              <T
                numberOfLines={1}
                style={[styles.rowAnswer, card.grow, state === "superseded" && styles.struck]}
              >
                {d.answer}
              </T>
              <Icon name={icon} size={16} tint={BAR[state]} />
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
  box: { paddingLeft: 28, paddingRight: 20, gap: 0 },
  ghost: { borderColor: "transparent", backgroundColor: "transparent" },
  bar: { position: "absolute", top: 16, bottom: 16, left: 10, width: 4, borderRadius: 2 },
  faded: { opacity: 0.5 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { flexDirection: "row", alignItems: "center", gap: 4 },
  answer: { marginTop: 6 },
  reason: { marginTop: 4 },
  meta: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  ink: { color: color.foreground },
  underline: { textDecorationLine: "underline" },
  pill: {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  list: { paddingHorizontal: 16, paddingVertical: 12, gap: 0 },
  listHead: { marginBottom: 8 },
  row: { paddingVertical: 8 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  rowAnswer: {
    fontFamily: font.serifMedium,
    fontSize: pt(14),
    lineHeight: pt(19),
    color: color.foreground,
  },
  struck: { textDecorationLine: "line-through", color: color.mutedForeground },
})
