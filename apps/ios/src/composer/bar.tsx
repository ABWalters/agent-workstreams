// The buttons of a one-row bar.
import type { SFSymbol } from "expo-symbols"
import type { ReactNode } from "react"
import { ActivityIndicator, Pressable, View } from "react-native"
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated"
import { choosePicture, type Picture } from "../native/pictures.ts"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { styles } from "./bar-styles.ts"
import type { Dictating } from "./useDictation.ts"

export const MAX_PICTURES = 4
const DIM = "#a3a3a8"

export function Tool(props: {
  icon: SFSymbol
  label: string
  grey?: boolean
  dim?: boolean
  disabled?: boolean
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: !!props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.round, props.grey && styles.grey]}
    >
      <Icon
        name={props.icon}
        size={props.icon === "stop.fill" ? 16 : 22}
        {...(props.dim || props.disabled ? { tint: DIM } : {})}
      />
    </Pressable>
  )
}

// A tool's place in the row: closed it takes no width, open it slides in and the field makes room.
// Reduced motion (withTiming's default follows the system) places it at once.
export function Slot(props: { open: boolean; children: ReactNode }) {
  const { open } = props
  const style = useAnimatedStyle(() => ({
    width: withTiming(open ? 44 : 0, { duration: 180 }),
    // The row's gap goes with a closed place.
    marginHorizontal: withTiming(open ? 0 : -1, { duration: 180 }),
    opacity: withTiming(open ? 1 : 0, { duration: 180 }),
  }))
  return (
    <Animated.View
      style={[styles.slot, style]}
      pointerEvents={open ? "auto" : "none"}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
    >
      {props.children}
    </Animated.View>
  )
}

// The row's left place: the questions left while the bar is at rest, cross-fading to the plus.
export function Lead(props: {
  tools: boolean
  asks: { count: number; label: string } | null
  // The plus; a hosted hub takes no pictures.
  children: ReactNode
}) {
  const { tools, asks } = props
  return (
    <Slot open={tools ? !!props.children : !!asks}>
      <View style={styles.round}>
        <Fade shown={tools}>{props.children}</Fade>
        {asks && (
          <Fade shown={!tools}>
            <View accessible accessibilityLabel={asks.label} style={styles.round}>
              <View style={styles.asks}>
                <T style={styles.asksCount}>{asks.count}</T>
              </View>
            </View>
          </Fade>
        )}
      </View>
    </Slot>
  )
}

// One of two things that share a place: the shown one fades in over the other.
function Fade({ shown, children }: { shown: boolean; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: withTiming(shown ? 1 : 0, { duration: 180 }) }))
  return (
    <Animated.View
      style={[styles.over, style]}
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
    >
      {children}
    </Animated.View>
  )
}

export function AddPicture(props: { count: number; add: (picture: Picture) => void }) {
  return (
    <Tool
      icon="plus"
      label="Add a picture"
      disabled={props.count >= MAX_PICTURES}
      onPress={() => choosePicture(props.add)}
    />
  )
}

export function Mic(props: { into: Dictating; mic: "on" | "off" | "nokey" }) {
  const label = { on: "Dictate", off: "Microphone is off", nokey: "Dictation is not set up" }
  return (
    <Tool
      icon={props.mic === "on" ? "mic" : "mic.slash"}
      label={label[props.mic]}
      dim={props.mic !== "on"}
      disabled={props.mic === "nokey" || props.into.state.phase === "transcribing"}
      onPress={props.into.start}
    />
  )
}

export function Arrow(props: {
  label: string
  off?: boolean
  spinning?: boolean
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: !!props.off, busy: !!props.spinning }}
      disabled={props.off || props.spinning}
      onPress={props.onPress}
      style={[styles.round, styles.filled, props.off && styles.grey]}
    >
      {props.spinning ? (
        <ActivityIndicator color={color.onPrimary} />
      ) : (
        <Icon name="arrow.up" size={20} tint={props.off ? DIM : color.onPrimary} />
      )}
    </Pressable>
  )
}

export function Pill(props: {
  word: string
  label: string
  count?: number | null
  icon?: SFSymbol
  tone?: "ink" | "accent" | "outline"
  off?: boolean
  busy?: boolean
  onPress: () => void
}) {
  const outline = props.tone === "outline"
  const ink = props.off ? DIM : outline ? color.foreground : color.onPrimary
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: !!props.off, busy: !!props.busy }}
      disabled={props.off || props.busy}
      onPress={props.onPress}
      style={[
        styles.pill,
        props.tone === "accent" && styles.accent,
        outline && styles.outline,
        props.off && styles.grey,
      ]}
    >
      {!!props.word && (
        <T style={[styles.word, { color: ink }]} numberOfLines={1}>
          {props.word}
        </T>
      )}
      {props.count != null &&
        (outline ? (
          <T style={styles.word}>{props.count}</T>
        ) : (
          <View style={styles.badge}>
            <T style={[styles.count, props.tone === "accent" && styles.countAccent]}>
              {props.count}
            </T>
          </View>
        ))}
      {props.busy ? (
        <ActivityIndicator size="small" color={ink} />
      ) : (
        props.icon && <Icon name={props.icon} size={14} tint={ink} />
      )}
    </Pressable>
  )
}
