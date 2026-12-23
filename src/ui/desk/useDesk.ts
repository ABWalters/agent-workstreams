// Whether this window is wide enough for the desk. The native app draws its own screens.
import { DESK_MIN_WIDTH } from "@status-hub/core"
import { type Accessor, createSignal, onCleanup } from "solid-js"

export function useDesk(): Accessor<boolean> {
  const list = window.matchMedia?.(`(min-width: ${DESK_MIN_WIDTH}px)`)
  const fits = () => !!list?.matches && !window.workstreamsNative
  const [desk, setDesk] = createSignal(fits())
  const change = () => setDesk(fits())
  list?.addEventListener?.("change", change)
  onCleanup(() => list?.removeEventListener?.("change", change))
  return desk
}
