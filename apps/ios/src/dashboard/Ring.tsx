// The snackbar's ring: empties once over the time left. Two half circles, each clipped to its side,
// so the app needs no drawing library. With reduced motion, the seconds instead.
import { useEffect, useState } from "react"
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"

const SIZE = 28
const STROKE = 2.5

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced)
    const listening = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced)
    return () => listening.remove()
  }, [])
  return reduced
}

function Seconds(props: { left: number }) {
  const [seconds, setSeconds] = useState(() => Math.ceil(props.left / 1000))
  useEffect(() => {
    const end = Date.now() + props.left
    const timer = setInterval(
      () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      250,
    )
    return () => clearInterval(timer)
  }, [props.left])
  return (
    <View style={styles.ring}>
      <T style={styles.seconds}>{seconds}</T>
    </View>
  )
}

// Mount it anew (a key) for each run.
export function Ring(props: { left: number; ms: number; bad?: boolean }) {
  const reduced = useReducedMotion()
  // How much of the circle is left, in degrees.
  const [angle] = useState(() => new Animated.Value((360 * props.left) / Math.max(props.ms, 1)))
  const [left] = useState(props.left)
  useEffect(() => {
    const run = Animated.timing(angle, {
      toValue: 0,
      duration: left,
      easing: Easing.linear,
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [angle, left])

  if (props.bad) {
    return <Icon name="exclamationmark.circle" size={22} tint={color.onPrimary} />
  }
  if (reduced) return <Seconds left={left} />
  const turn = (inputRange: number[], outputRange: string[]) => ({
    transform: [{ rotate: angle.interpolate({ inputRange, outputRange }) }],
  })
  return (
    <View style={styles.ring} importantForAccessibility="no-hide-descendants">
      <View style={[styles.half, { left: SIZE / 2 }]}>
        <Animated.View
          style={[
            styles.arc,
            { left: -SIZE / 2 },
            turn([0, 180, 360], ["-135deg", "45deg", "45deg"]),
          ]}
        />
      </View>
      <View style={[styles.half, { left: 0 }]}>
        <Animated.View style={[styles.arc, turn([0, 180, 360], ["45deg", "45deg", "225deg"])]} />
      </View>
      <Icon name="checkmark" size={12} tint={color.onPrimary} />
    </View>
  )
}

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" },
  half: { position: "absolute", top: 0, width: SIZE / 2, height: SIZE, overflow: "hidden" },
  arc: {
    position: "absolute",
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: STROKE,
    borderColor: "transparent",
    borderTopColor: color.onPrimary,
    borderRightColor: color.onPrimary,
  },
  seconds: { color: color.onPrimary, fontFamily: font.bold, fontSize: pt(14) },
})
