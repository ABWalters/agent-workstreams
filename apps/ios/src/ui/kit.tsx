// The few pieces every screen is made of.
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect"
import { type SFSymbol, SymbolView } from "expo-symbols"
import type { ReactNode } from "react"
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextProps,
  type TextStyle,
  View,
  type ViewStyle,
} from "react-native"
import { color, font, pt, shadow } from "./theme.ts"

// The face of all text, for what cannot be a <T>.
export const textStyle: TextStyle = {
  fontFamily: font.sans,
  fontSize: pt(15),
  color: color.foreground,
}

export function T({ style, ...props }: TextProps) {
  return <Text {...props} style={[textStyle, style]} />
}

export function Glass({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const glass = isLiquidGlassAvailable()
  const Box = glass ? GlassView : View
  return <Box style={[!glass && styles.plain, style]}>{children}</Box>
}

export function Icon({ name, size = 20, tint }: { name: SFSymbol; size?: number; tint?: string }) {
  return <SymbolView name={name} size={size} tintColor={tint ?? color.foreground} />
}

export function IconButton(props: {
  icon: SFSymbol
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Glass style={styles.round}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.label}
        disabled={props.disabled}
        onPress={props.onPress}
        style={[styles.hit, props.disabled && styles.disabled]}
      >
        <Icon name={props.icon} />
      </Pressable>
    </Glass>
  )
}

export function Button(props: {
  label: string
  onPress: () => void
  quiet?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.button, props.quiet && styles.quiet, props.disabled && styles.disabled]}
    >
      <T style={[styles.buttonText, props.quiet && styles.quietText]}>{props.label}</T>
    </Pressable>
  )
}

export function Dot({ tone = color.agent }: { tone?: string }) {
  return <View style={[styles.dot, { backgroundColor: tone }]} />
}

export function Pill({ text, ink = color.agentInk }: { text: string; ink?: string }) {
  return (
    <View style={[styles.pill, { borderColor: ink }]}>
      <Dot tone={ink} />
      <T style={[styles.pillText, { color: ink }]}>{text}</T>
    </View>
  )
}

const styles = StyleSheet.create({
  plain: {
    backgroundColor: color.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.borderStrong,
    ...shadow,
  },
  round: { width: 44, height: 44, borderRadius: 22 },
  hit: { flex: 1, alignItems: "center", justifyContent: "center" },
  button: {
    minHeight: 40,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: color.primary,
  },
  quiet: { backgroundColor: color.background, borderWidth: 1, borderColor: color.borderStrong },
  disabled: { opacity: 0.4 },
  buttonText: { fontFamily: font.bold, color: color.onPrimary },
  quietText: { color: color.foreground },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: { fontSize: pt(12) },
})
