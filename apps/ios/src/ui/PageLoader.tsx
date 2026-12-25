// The loader of an opening page, drawn natively over the web view until the page first speaks
// (docs/design/2026-12-23-page-loader). The line and the timing are the core's, as on the web.
import {
  LINE_MAX_WIDTH,
  LINE_ORB,
  LINE_REEL_MS,
  LINE_TRAILS,
  type LoaderLine,
  lineAt,
  lineDash,
  lineFrame,
  lineRest,
  loaderLine,
  mixFor,
  type Opening,
  openingWords,
  trailDash,
} from "@threadwrangler/core"
import { useEffect, useMemo, useState } from "react"
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native"
import Animated, {
  Easing,
  FadeIn,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import { scheduleOnRN } from "react-native-worklets"
import { T } from "./kit.tsx"
import { Orb, TINT_HEX } from "./Orb.tsx"
import { useOrbId } from "./servers.tsx"
import { color, font } from "./theme.ts"

const AnimatedPath = Animated.createAnimatedComponent(Path)
const TRACK = "#e0e0e4"
const STOP_MS = 700
const WIDE_FROM = 560
// Where the hub's page puts its title and margins, so nothing jumps as the cover goes.
const TITLE_TOP = 70
const MARGIN = 32

type Props = {
  id: string
  title?: string
  opening: Opening
  onRetry: () => void
  onChange: () => void
  // The cover has gone.
  onGone: () => void
}

type Drawn = { x: number; y: number; head: number; drawn: number; lap: number; live: boolean }

export function PageLoader({ id, title, opening, onRetry, onChange, onGone }: Props) {
  const orbId = useOrbId(id)
  const reduced = useReducedMotion()
  const [width, setWidth] = useState(0)
  const line = useMemo<LoaderLine | null>(() => {
    const own = Math.min(width, LINE_MAX_WIDTH)
    return own > 0 ? loaderLine(own, own >= WIDE_FROM) : null
  }, [width])
  const { phase, shown } = opening
  const moving = phase === "loading" || phase === "slow"
  const failed = phase === "failed" || phase === "offline"
  const ready = phase === "ready"
  const words = openingWords(phase)

  // The first lap's clock, and the way through stopping or leaving.
  const clock = useSharedValue(0)
  const leave = useSharedValue(0)
  const cover = useSharedValue(1)
  const frames = useFrameCallback((info) => {
    clock.value = info.timeSinceFirstFrame
  }, false)
  useEffect(() => {
    const run = moving && !reduced
    if (run) {
      clock.value = 0
      leave.value = 0
    }
    frames.setActive(run)
  }, [moving, reduced, frames, clock, leave])
  useEffect(() => {
    if (failed) leave.value = withTiming(1, { duration: STOP_MS, easing: Easing.linear })
    if (!ready) return
    if (!shown) return onGone()
    leave.value = 0
    if (!reduced) leave.value = withTiming(1, { duration: LINE_REEL_MS, easing: Easing.linear })
    cover.value = withDelay(
      reduced ? 0 : 140,
      withTiming(0, { duration: reduced ? 120 : 240 }, (done) => {
        if (done) scheduleOnRN(onGone)
      }),
    )
  }, [failed, ready, shown, reduced, leave, cover, onGone])
  useEffect(() => {
    if (phase === "loading") AccessibilityInfo.announceForAccessibility(`Opening ${title ?? ""}`)
    const said = openingWords(phase)
    if (said) AccessibilityInfo.announceForAccessibility(`${said.title} ${said.detail}`)
  }, [phase, title])

  const drawn = useDerivedValue<Drawn>(() => {
    if (!line) return { x: 0, y: 0, head: 0, drawn: 0, lap: 0, live: false }
    const rest = lineRest(line)
    if (reduced) {
      const head = failed ? line.cut : rest
      const at = lineAt(line, head)
      return { ...at, head, drawn: failed ? line.cut : line.length, lap: 1, live: false }
    }
    const now = lineFrame(line, clock.value)
    if (failed) {
      const u = 1 - (1 - leave.value) ** 3
      const from = clock.value > 0 ? now : { head: line.cut, drawn: line.cut }
      const head = from.head + ((line.cut - from.head + line.length) % line.length) * u
      const length = from.drawn + (line.cut - from.drawn) * u
      return { ...lineAt(line, head), head, drawn: length, lap: 1, live: false }
    }
    if (ready) {
      const u = leave.value
      return { ...now, drawn: now.drawn * (1 - u * u), live: false }
    }
    return { ...now, live: true }
  }, [line, reduced, failed, ready])

  const track = useAnimatedProps(() => {
    if (!line) return { strokeDasharray: [0, 0], strokeDashoffset: 0 }
    const d = drawn.value
    const dash = lineDash(line.length, d.head, d.drawn)
    return { strokeDasharray: dash.array, strokeDashoffset: dash.offset }
  }, [line])
  const orb = useAnimatedStyle(() => ({
    transform: [
      { translateX: drawn.value.x - LINE_ORB / 2 },
      { translateY: drawn.value.y - LINE_ORB / 2 },
    ],
  }))
  const fade = useAnimatedStyle(() => ({ opacity: cover.value }))
  const visible = !!line && (moving || failed || ready) && (shown || failed)

  return (
    <Animated.View style={[styles.cover, fade]} pointerEvents={ready ? "none" : "auto"}>
      <View style={styles.column}>
        {!!title && <T style={styles.title}>{title}</T>}
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.stage}>
          {visible && line && (
            <Animated.View entering={failed ? undefined : FadeIn.duration(reduced ? 120 : 240)}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Svg width={line.width} height={line.height} style={styles.art}>
                  <AnimatedPath {...stroke} d={line.d} stroke={TRACK} animatedProps={track} />
                  {LINE_TRAILS.map((tail) => (
                    <Trail
                      key={tail.length}
                      line={line}
                      drawn={drawn}
                      tail={tail.length}
                      opacity={tail.opacity}
                      ink={TINT_HEX[mixFor(orbId).core]}
                    />
                  ))}
                </Svg>
                <Animated.View style={[styles.orb, orb]}>
                  <Orb id={orbId} size={LINE_ORB} dead={failed} />
                </Animated.View>
              </View>
            </Animated.View>
          )}
          {reduced && moving && !words && <T style={styles.say}>Opening…</T>}
          {words && (
            <View style={styles.say}>
              <T style={failed ? styles.heading : undefined}>{words.title}</T>
              <T style={styles.muted}>{words.detail}</T>
              <View style={styles.buttons}>
                <Pressable
                  accessibilityRole="button"
                  style={[styles.button, failed ? styles.ink : styles.outline]}
                  onPress={onRetry}
                >
                  <T style={[styles.buttonText, failed && styles.onInk]}>Try again</T>
                </Pressable>
                {failed && (
                  <Pressable accessibilityRole="button" style={styles.button} onPress={onChange}>
                    <T style={styles.muted}>Change server address</T>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </View>
      </View>
    </Animated.View>
  )
}

const stroke = {
  fill: "none",
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const

function Trail(props: {
  line: LoaderLine
  drawn: SharedValue<Drawn>
  tail: number
  opacity: number
  ink: string
}) {
  const { line, drawn, tail, opacity, ink } = props
  const animated = useAnimatedProps(() => {
    const d = drawn.value
    const dash = trailDash(line, d, tail)
    return {
      strokeDasharray: dash.array,
      strokeDashoffset: dash.offset,
      strokeOpacity: d.live ? opacity : 0,
    }
  }, [line, tail, opacity])
  return <AnimatedPath {...stroke} d={line.d} stroke={ink} animatedProps={animated} />
}

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: color.background,
  },
  column: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: MARGIN },
  title: {
    marginTop: TITLE_TOP,
    fontFamily: font.serifMedium,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  stage: { marginTop: 14 },
  art: { overflow: "visible" },
  orb: { position: "absolute", top: 0, left: 0 },
  say: { marginTop: 22, maxWidth: 440, gap: 6 },
  heading: { fontFamily: font.serifMedium, fontSize: 24, lineHeight: 29 },
  muted: { color: color.mutedForeground },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 10 },
  button: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    justifyContent: "center",
  },
  ink: { backgroundColor: color.primary },
  outline: { borderWidth: 1, borderColor: color.borderStrong },
  buttonText: { fontFamily: font.bold },
  onInk: { color: color.onPrimary },
})
