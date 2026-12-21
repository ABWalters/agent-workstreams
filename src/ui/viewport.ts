// The on-screen keyboard. iOS does not resize the layout viewport for it, so anything fixed to the
// bottom sits behind the keyboard. `visualViewport` reports what is really visible: the inset is
// the part of the layout viewport the keyboard covers, in px. `trackKeyboard` also mirrors it to
// the `--kb` custom property so CSS can lift the dock and sheets with `bottom: var(--kb)`.
import { createSignal, onCleanup, onMount } from "solid-js"

export function keyboardInsetOf(
  innerHeight: number,
  vv: { height: number; offsetTop: number } | null | undefined,
): number {
  if (!vv) return 0
  return Math.max(0, Math.round(innerHeight - (vv.height + vv.offsetTop)))
}

export function keyboardInset() {
  const [inset, setInset] = createSignal(0)
  onMount(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const next = keyboardInsetOf(window.innerHeight, vv)
      setInset(next)
      document.documentElement.style.setProperty("--kb", `${next}px`)
    }
    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    onCleanup(() => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
      document.documentElement.style.removeProperty("--kb")
    })
  })
  return inset
}
