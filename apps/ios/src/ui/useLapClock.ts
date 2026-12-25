// The loader line's clock: the time since it started, for as long as it runs.
import { useCallback, useEffect } from "react"
import { type FrameInfo, useFrameCallback, useSharedValue } from "react-native-reanimated"

export function useLapClock(running: boolean) {
  const clock = useSharedValue(0)
  // It must keep its identity: Reanimated registers a new function afresh, counting from zero.
  const tick = useCallback(
    (info: FrameInfo) => {
      "worklet"
      clock.value = info.timeSinceFirstFrame
    },
    [clock],
  )
  const frames = useFrameCallback(tick, false)
  useEffect(() => {
    if (running) clock.value = 0
    frames.setActive(running)
  }, [running, frames, clock])
  return clock
}
