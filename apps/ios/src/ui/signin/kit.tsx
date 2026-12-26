// What the hub choice and sign-in screens are made of (docs/design/2026-12-25-sign-in).
import type { ReactNode } from "react"
import { Modal, Pressable, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { KeyboardScrollView } from "../KeyboardScrollView.tsx"
import { IconButton, T } from "../kit.tsx"
import { Orb } from "../Orb.tsx"
import { color, font, pt } from "../theme.ts"

export function Screen(props: {
  onBack?: (() => void) | undefined
  foot: ReactNode
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <View
      style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
    >
      <KeyboardScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {props.onBack ? (
          <View style={styles.back}>
            <IconButton icon="chevron.left" label="Back" onPress={props.onBack} />
          </View>
        ) : (
          <View style={styles.brand}>
            <Orb id="threadwrangler" size={22} />
            <T style={styles.name}>Threadwrangler</T>
          </View>
        )}
        {props.children}
      </KeyboardScrollView>
      <View style={styles.foot}>{props.foot}</View>
    </View>
  )
}

export function Title({ children, then }: { children: string; then?: string }) {
  return (
    <T accessibilityRole="header" style={styles.title}>
      {children}
      {then ? <T style={[styles.title, styles.muted]}> {then}</T> : null}
    </T>
  )
}

export function Found({ name, children }: { name?: string; children: string }) {
  return (
    <View style={styles.found}>
      {name ? <T style={styles.name}>{name}</T> : null}
      <T style={styles.said}>{children}</T>
    </View>
  )
}

export function Action(props: {
  label: string
  onPress: () => void
  quiet?: boolean
  off?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!props.off }}
      disabled={props.off}
      onPress={props.onPress}
      style={[styles.button, props.quiet && styles.quiet, props.off && styles.off]}
    >
      <T style={[styles.buttonText, !props.quiet && styles.onPrimary]}>{props.label}</T>
    </Pressable>
  )
}

export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <T style={styles.linkText}>{label}</T>
    </Pressable>
  )
}

// Over the screen, from the bottom. A tap outside closes it.
export function BottomSheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="slide" onRequestClose={props.onClose}>
      <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={props.onClose} />
      <View style={[styles.low, { paddingBottom: insets.bottom + 16 }]}>
        <T accessibilityRole="header" style={styles.sheetTitle}>
          {props.title}
        </T>
        {props.children}
      </View>
    </Modal>
  )
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 24,
    backgroundColor: color.background,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  body: { gap: 22 },
  back: { alignItems: "flex-start" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  name: { fontFamily: font.bold },
  title: {
    fontFamily: font.serifMedium,
    fontSize: pt(32),
    lineHeight: pt(37),
    letterSpacing: -0.5,
  },
  muted: { color: color.mutedForeground },
  found: { borderWidth: 1, borderColor: color.borderStrong, borderRadius: 18, padding: 17, gap: 4 },
  said: { fontSize: pt(15), color: color.mutedForeground },
  foot: { gap: 10, paddingTop: 12 },
  button: {
    minHeight: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.primary,
  },
  quiet: { backgroundColor: color.background, borderWidth: 1, borderColor: color.borderStrong },
  off: { opacity: 0.4 },
  buttonText: { fontFamily: font.bold },
  onPrimary: { color: color.onPrimary },
  link: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  linkText: { fontFamily: font.medium, fontSize: pt(15), textDecorationLine: "underline" },
  scrim: { flex: 1, backgroundColor: "rgba(20,16,10,0.22)" },
  low: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 24,
    gap: 12,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: color.background,
  },
  sheetTitle: { fontFamily: font.serifMedium, fontSize: pt(26), lineHeight: pt(31) },
})
