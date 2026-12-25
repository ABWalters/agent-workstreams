// Whether this window is wide enough for the desk. The native app draws its own screens.
// A touch screen (a tablet) also needs landscape: tall, it is one column, like a phone. A desktop
// window keeps the width alone, however tall it is.
import { DESK_MIN_WIDTH } from "@threadwrangler/core"
import { type Accessor, createSignal, onCleanup } from "solid-js"
import { COARSE_QUERY } from "../pointer.ts"

export type DeskInput = { wide: boolean; touch: boolean; landscape: boolean; native: boolean }

export function fitsDesk(input: DeskInput): boolean {
  return input.wide && !input.native && (!input.touch || input.landscape)
}

export function useDesk(): Accessor<boolean> {
  const wide = window.matchMedia?.(`(min-width: ${DESK_MIN_WIDTH}px)`)
  const touch = window.matchMedia?.(COARSE_QUERY)
  const landscape = window.matchMedia?.("(orientation: landscape)")
  const lists = [wide, touch, landscape]
  const fits = () =>
    fitsDesk({
      wide: !!wide?.matches,
      touch: !!touch?.matches,
      landscape: !!landscape?.matches,
      native: !!window.threadwranglerNative,
    })
  const [desk, setDesk] = createSignal(fits())
  const change = () => setDesk(fits())
  for (const list of lists) list?.addEventListener?.("change", change)
  onCleanup(() => {
    for (const list of lists) list?.removeEventListener?.("change", change)
  })
  return desk
}
