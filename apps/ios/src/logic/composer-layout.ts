import type { DictationPhase } from "../../../../packages/core/src/dictation.ts"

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

// Whether the reply composer takes its two rows (field above; image, mic and primary action below)
// or rests as one (field beside the primary action). Anything in progress keeps it open.
export function composerExpanded(c: {
  // The page takes a reply at all; a finished one has no field.
  reply: boolean
  focused: boolean
  text: boolean
  // Attached, or still uploading.
  pictures: boolean
  dictation: DictationPhase
  error: boolean
}): boolean {
  if (c.error) return true
  return c.reply && (c.focused || c.text || c.pictures || c.dictation !== "idle")
}

// Whether the keyboard belongs to the composer or the comment box, not to a field of the page. A
// field that left without saying it lost the focus is overruled by the page's own `typing`.
export const dockHasKeyboard = (s: { focused: boolean; typing: boolean; keyboard: number }) =>
  s.focused && !s.typing && s.keyboard > 0
