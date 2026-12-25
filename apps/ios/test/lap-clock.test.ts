// The loader is drawn again on every update of its page. Its line must go on, not start over.
// This runs Reanimated's own frame-callback hook and registry, with the UI thread played here.
import { expect, mock, test } from "bun:test"
import { createElement, useState } from "react"
import { act, create } from "react-test-renderer"

let frames: ((now: number) => void)[] = []
globalThis.requestAnimationFrame = (run: (now: number) => void) => frames.push(run)
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const frame = (now: number) => {
  const due = frames
  frames = []
  for (const run of due) run(now)
}

mock.module("react-native-worklets", () => ({
  scheduleOnUI: (run: (...args: unknown[]) => void, ...args: unknown[]) => run(...args),
}))
const reanimated = "../node_modules/react-native-reanimated/src"
const { useFrameCallback } = await import(`${reanimated}/hook/useFrameCallback.ts`)
mock.module("react-native-reanimated", () => ({
  useFrameCallback,
  useSharedValue: (initial: number) => useState(() => ({ value: initial }))[0],
}))
const { useLapClock } = await import("../src/ui/useLapClock.ts")

test("an update of the page does not restart the line", () => {
  let clock = { value: -1 }
  let mounts = 0
  function Loader(_: { update: number; running: boolean }) {
    useState(() => mounts++)
    clock = useLapClock(_.running)
    return null
  }
  const draw = (update: number, running = true) => createElement(Loader, { update, running })

  let view!: ReturnType<typeof create>
  act(() => {
    view = create(draw(0))
  })
  const seen: number[] = []
  // A frame each 100 ms and an update of the page every third one.
  for (let at = 0; at <= 1200; at += 100) {
    frame(1000 + at)
    seen.push(clock.value)
    if (at % 300 === 200) act(() => view.update(draw(at)))
  }
  expect(mounts).toBe(1)
  expect(seen).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200])

  // Stopped and run again, it does start over.
  act(() => view.update(draw(1, false)))
  act(() => view.update(draw(2)))
  frame(5000)
  expect(clock.value).toBe(0)
  act(() => view.unmount())
})
