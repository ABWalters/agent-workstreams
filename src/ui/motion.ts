// The bar's motion, on the Web Animations API: a state change blurs the new content in (200 ms
// from 5 px and .94 scale), a press springs (scale .92, 1.03, rest over 420 ms). Reduced motion:
// a 120 ms fade, and no spring.
const reduced = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
const canAnimate = (el: HTMLElement) => typeof el.animate === "function"

export function blurIn(el: HTMLElement) {
  if (!canAnimate(el)) return
  if (reduced()) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: "ease-out" })
    return
  }
  el.animate(
    [
      { opacity: 0, filter: "blur(5px)", transform: "scale(.94)" },
      { opacity: 1, filter: "blur(0)", transform: "scale(1)" },
    ],
    { duration: 200, easing: "ease-out" },
  )
}

export function press(el: HTMLElement) {
  if (!canAnimate(el) || reduced()) return
  el.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(.92)", offset: 0.3 },
      { transform: "scale(1.03)", offset: 0.65 },
      { transform: "scale(1)" },
    ],
    { duration: 420, easing: "ease-out" },
  )
}
