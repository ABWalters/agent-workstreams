// The proposed plan: one line per step with a circle to leave it out, drafted until Send.
import type { BlockView } from "@status-hub/contract"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { card } from "./card.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

export function Steps({ block }: { block: BlockView }) {
  const { page, snapshot } = usePage()
  const finished = snapshot.view?.workstream.state === "finished"
  const steps = (block.steps ?? []).map((s) => ({
    ...s,
    left: s.out || snapshot.drafts.left.includes(`${block.id}/${s.id}`),
  }))
  const left = steps.filter((s) => s.left).length
  return (
    <View style={card.box}>
      <T style={card.headText}>Proposed next steps</T>
      {steps.map((step) => (
        <View key={step.id} style={styles.row}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !step.left, disabled: step.out || finished }}
            accessibilityLabel={step.text}
            disabled={step.out || finished}
            hitSlop={12}
            onPress={() => page.toggleLeave(block, step.id)}
            style={[styles.circle, !step.left && styles.on]}
          >
            {!step.left && <Icon name="checkmark" size={11} tint={color.onPrimary} />}
          </Pressable>
          <T style={[type.body, card.grow, step.left && type.struck]}>{step.text}</T>
          {(step.owner || step.when) && (
            <T
              style={[type.caption, type.muted, step.owner?.toLowerCase() === "you" && styles.you]}
            >
              {[step.owner, step.when].filter(Boolean).join(" · ")}
            </T>
          )}
        </View>
      ))}
      <T style={[type.caption, type.muted]}>
        {steps.length - left} of {steps.length} {steps.length === 1 ? "step" : "steps"}
        {left > 0 ? ` · ${left} left out` : ""}
      </T>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 40,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  circle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  on: { backgroundColor: color.primary, borderColor: color.primary },
  you: { color: color.agentInk },
})
