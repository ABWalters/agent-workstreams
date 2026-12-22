// Where the page ends over the app's composer. The composer sits at the bottom of the screen and
// sticks to the keyboard; the web view ends at its top edge, so all of the page can be scrolled to.
// `composer` is its height, or null when none is shown. The keyboard covers the safe area, so the
// two never add up.
export function pageBottom({
  composer,
  keyboard,
  safe,
}: {
  composer: number | null
  keyboard: number
  safe: number
}): number {
  // With no composer of the app's, the page has the screen and deals with its own keyboard.
  return composer === null ? 0 : composer + Math.max(keyboard, safe)
}
