// Tells the hub someone is using this page, so it holds "needs you" notifications. Only real input
// counts: a tab left open on an unattended screen must not silence them.
import { transport } from "./platform.ts"

const EVERY_MS = 60_000
const INPUT = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]

export function reportPresence(): void {
  let at = -EVERY_MS
  const used = () => {
    if (performance.now() - at < EVERY_MS) return
    at = performance.now()
    void transport.reportActive()
  }
  for (const name of INPUT) window.addEventListener(name, used, { passive: true, capture: true })
}
