// The quiet second action (Send, or Answer after a reply), then the primary action itself, which changes with the page.
import type { ComposerModel } from "@threadwrangler/core"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"

type Props = {
  model: ComposerModel
  disabled: boolean
  // A Send beside the primary action cannot be pressed yet.
  busy: boolean
  onPrimary: () => void
  onSend: () => void
  onAnswer: () => void
  // Beside the field: only as wide as the buttons.
  compact: boolean
}

const ARROW = {
  answer: "arrow.down",
  send: "arrow.up",
  next: "chevron.right",
  home: "house",
} as const

export function Actions({ model, disabled, busy, onPrimary, onSend, onAnswer, compact }: Props) {
  const { primary, tone, secondary, reply } = model
  const ink = tone === "off" ? color.mutedForeground : color.onPrimary
  return (
    <View style={[styles.actions, compact && styles.compact]}>
      {!!secondary && (
        <Pressable
          accessibilityRole="button"
          disabled={secondary.action === "send" && busy}
          onPress={secondary.action === "send" ? onSend : onAnswer}
          style={styles.extra}
        >
          <T style={styles.extraText} numberOfLines={1}>
            {secondary.label}
            {secondary.badge === null ? "" : ` ${secondary.badge}`}
          </T>
          <Icon name={ARROW[secondary.action]} size={14} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPrimary}
        style={[
          styles.primary,
          { backgroundColor: tone === "accent" ? color.agent : color.primary },
          tone === "off" && styles.off,
          disabled && tone !== "off" && styles.disabled,
          !reply && styles.wide,
        ]}
      >
        <T style={[styles.label, { color: ink }]} numberOfLines={1}>
          {primary.label}
        </T>
        {primary.badge !== null && (
          <View style={styles.badge}>
            <T style={styles.count}>{primary.badge}</T>
          </View>
        )}
        <Icon name={ARROW[primary.action]} size={14} tint={ink} />
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  actions: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 6,
  },
  compact: { flex: 0, flexShrink: 1 },
  extra: { flexDirection: "row", alignItems: "center", gap: 6, height: 44, flexShrink: 1 },
  extraText: { fontFamily: font.medium, flexShrink: 1 },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 44,
    flexShrink: 1,
    paddingHorizontal: 16,
    borderRadius: 22,
  },
  wide: { flex: 1 },
  off: { backgroundColor: color.muted },
  disabled: { opacity: 0.45 },
  label: { fontFamily: font.bold, flexShrink: 1 },
  badge: { paddingHorizontal: 7, borderRadius: 999, backgroundColor: color.onPrimary },
  count: { fontFamily: font.bold, fontSize: pt(12), color: color.agentInk },
})
