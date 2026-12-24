// Whether the primary pointer is a finger. Touch devices get tap-to-comment and sheets; fine
// pointers keep the hover "+" and the selection pop-up. Reactive, so a tablet with a keyboard
// that switches pointer follows.
import { createSignal, onCleanup } from "solid-js"

export const COARSE_QUERY = "(pointer: coarse)"

const matches = () => typeof window !== "undefined" && !!window.matchMedia?.(COARSE_QUERY).matches

export function useCoarse() {
  const [coarse, setCoarse] = createSignal(matches())
  const list = typeof window !== "undefined" ? window.matchMedia?.(COARSE_QUERY) : undefined
  if (list?.addEventListener) {
    const change = () => setCoarse(list.matches)
    list.addEventListener("change", change)
    onCleanup(() => list.removeEventListener("change", change))
  }
  return coarse
}
