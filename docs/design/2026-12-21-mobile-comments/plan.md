# Commenting on a phone: implementation plan

Design: `board.html` (live) and `board.png` (390 px, 2×) in this folder. Chosen direction:
**B, tap a block, act from the bottom.** Source read:
(`Page.tsx`, `BlockFrame.tsx`, `components/Comments.tsx`, `drafts.ts`, `theme.css`, `DESIGN.md`,
`docs/pwa.md`). No production code was changed.

Scope: the `(pointer: coarse)` path only. Desktop keeps the hover "+", the mouseup menu and the
inline ComposeBox. Not tried on a real iPhone yet; the iOS behaviour below must be checked there.

## Behaviour

- **Targets.** One `Target` value, shared by desktop and touch:
  `{ block } | { block, quote } | { block, line: { from, to, side } } | { block, spot: { x, y } }`.
  `x`, `y` are 0–1 of the image box. `drafts.ts` `CommentDraft` and `Compose` get an optional
  `line` and `spot` beside `quote`; the batch item carries them (hub schema change, small).
- **Tap a block.** A tap (pointerup within 10 px and 300 ms of pointerdown, no selection) on a
  block's prose selects it. Taps on `a`, `button`, `input`, `[role]`, `summary`, code line numbers
  and images keep their own meaning. A second tap on the selected block, ×, a tap elsewhere, or
  scrolling the block fully out of view clears it. Folded blocks (inert) are never targets.
- **Select text.** Never draw our own menu near the selection: iOS's callout owns that space and
  cannot be extended from the web. Listen to `selectionchange`, debounced 250 ms; if the range is
  inside one block's `.block-body` and non-empty, the target becomes `{ block, quote }` (first
  500 chars, as today). The callout's Copy / Look Up keep working. Drop the `onMouseUp` path on
  coarse pointers.
- **Code and diff lines.** Tap a line number: target that line. Tap another number in the same
  block: extend to a range. "+1 line" in the bar extends by one. Lines with comments show an 8 px
  cobalt dot at the row's right end.
- **Images.** First tap selects the image block; a second tap drops a crosshair at the tap point
  (drag to move). "Whole image" clears the spot. Earlier comments with spots show numbered pins.
  No long-press handlers anywhere: long-press belongs to iOS (selection, image save).
- **Action bar.** Replaces the dock composer while a target is set (the composer returns when it
  clears). Label line: what is targeted ("On *Where it stands*", the quote, "Line 41 ·
  session.ts", "Spot on image"). Buttons: **Comment** (cobalt, grows), then **Quote in reply**
  for text, **+1 line** / **Block** for lines, **Whole image** for spots.
- **Composer sheet.** "Comment" opens a bottom sheet: header "Comment on <target>", ×, the quote
  (if any), a 16 px textarea (autofocus), foot "Held until you send" + **Add comment**. Add puts
  the draft in `drafts` exactly as today (no Send now on touch). The quoted text keeps its
  `markQuote` highlight while the sheet is open. Scrim over the page; tap scrim = cancel, keeping
  the typed text in `compose` (as today).
- **Threads and drafts under a block.** Replace the inline thread and PendingComment cards on
  phone widths with chips: a dashed **pending** chip ("You: <text…>") per draft and one
  **"N comments · M outdated"** chip. Either opens the **thread sheet**: block title, Pending
  (dashed card, **Edit** reopens the composer sheet on that draft, **Delete** removes it), Sent
  (current thread, agent replies), then Outdated / Resolved as 44 px collapsed rows, then
  **Add a comment**. The stale note ("The block changed after you wrote this") shows in the
  pending card.
- **Dock and Send.** Unchanged: "N pending" chip and one cobalt Send. Tapping the chip opens the
  thread sheet in "All pending" form (every draft on the page, grouped by block, with jump links).
- **Sent card / fold.** Sent lines name the target: "Comment on line 41 · session.ts", "Comment on
  “quote…”", "Comment on image". Folded blocks cannot be targeted; a navigator jump or the fold
  pill opens them first. New drafts made while a send waits ride the next Send.
- **First-run hint.** Once per device (localStorage), a caption above the dock: "Tap any block to
  comment on it." Dismissed by the first target or after 3 page visits.

## Sizes (390 px phone)

| Piece | Size |
| --- | --- |
| Page column | left 18 px, right 56 px (edge tabs, as today); no left gutter on touch |
| Selected block ring | 2 px `--agent`, inset −8 px / −10 px, `--radius-md` |
| Action bar | fixed, left/right 10 px, bottom `max(26px, safe-area-bottom + 8px)`; radius 22 px; padding 10 / 10 / 10 / 14 px; label row 12 px text + 36 px × button; button row 44 px |
| Bar buttons | 44 px tall pills, 15 px semibold; primary cobalt, secondary outlined `--border-strong` |
| Composer sheet | radius 20 px top; padding 6 / 16 / 12 px; grabber 36 × 5 px; textarea 16 px, min 48 px, max 40 % of visual viewport then scrolls; Add comment 44 px |
| Thread sheet | top at ≥ 30 % of viewport, scrolls inside; rows 44 px min; pending card dashed `--border-strong`, Edit / Delete 36 px pills with 44 px hit |
| Chips under a block | 30 px tall, 12 px text, 44 px hit (`::after`); text ellipsis at 170 px |
| Diff rows | 24 px tall; number column 30 px; whole row height × 44 px hit via the number cell's `::after` (vertical neighbours share; 24 px rows are a known compromise) |
| Image crosshair | 44 px ring, 2 px `--agent`; pins 26 px, numbered |
| Scrim | `oklch(0.2 0.01 70 / 0.18)` → add a `--scrim` token |

## Keyboard: keeping the sheet above it

- iOS Safari does not resize the layout viewport for the keyboard, and `position: fixed;
  bottom: 0` sits behind it. Use `window.visualViewport`: on `resize` and `scroll`, set
  `--kb = max(0, innerHeight - (vv.height + vv.offsetTop))` on the sheet and position it with
  `bottom: var(--kb)`; when `--kb` is 0, pad with `env(safe-area-inset-bottom)`.
- Lock page scroll while a sheet is open (`overflow: hidden` on the scroller, `overscroll-behavior:
  contain` on the sheet) so iOS does not scroll the page under the keyboard.
- Before opening, scroll the target block so its top is 12 px under the top bar, so the quoted
  text stays visible above the sheet.
- Small hook, e.g. `src/ui/viewport.ts`: `keyboardInset(): Accessor<number>`. Test it on a device;
  this is the riskiest part.

## Steps

1. `Target` type and `drafts.ts` fields (`line`, `spot`); batch and hub schema; Sent-card lines.
   Behaviour tests in `drafts` and `sent` for the new target labels.
2. `viewport.ts` keyboard inset hook and a `Sheet` component (grabber, scrim, focus trap, Esc,
   swipe-down to close).
3. `useTarget` per page (one target at a time) and the tap / `selectionchange` handlers in
   `BlockFrame`, coarse pointer only. Remove the always-on gutter "+" on coarse pointers.
4. `ActionBar` that replaces `Composer` in the dock while a target is set.
5. `CommentSheet` (from ComposeBox) and `ThreadSheet` (from PendingComment + SentThread);
   chips under the block on phone widths.
6. Line targets in the diff/code renderer and spot targets in `Image.tsx` (both also usable on
   desktop via the gutter).
7. First-run hint; then try it on the iPhone (Safari tab and installed app): tap vs scroll,
   selection with handles, keyboard inset, sheet with VoiceOver.

## Open questions

- Should "Send now" (send one comment alone) exist on the phone, or only Add? The plan says Add only.
- Diff rows at 24 px are under 44 px. Accept, or grow rows to 32 px on touch (longer diffs)?
- Should C's review mode be added later for long diffs, as a toggle on top of B's targets?
