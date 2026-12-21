# Asks group, one question at a time: implementation plan

Design: `board.html` (live) and `board.webp` in this folder. Chosen direction: **A, numbered steps**.
No production code here.

## Behaviour (what ships)

- An Asks group (`interactive.type === "asks"`) shows **one question at a time**. A step strip sits
  above it: one circle per question plus a **Review** step on the page. A single Ask is unchanged.
- **Step states:** open (ring + number), drafted (grey fill + check), sent (white + check), changed
  (cobalt ring + dot), current (ink fill + underline). Each step's `aria-label` also says the state
  in words, so colour is never the only cue.
- **Header count:** "· N of M ready" on the page (drafted + sent) and "· N of M sent" on a card.
  Today's "answered" counts only sent answers, so a drafted pick does not show in it.
- **Moving:** Back / Next pills in the foot; Next becomes "Review" on the last question. ← / →
  and J / K step, 1–9 pick (the number after the last option opens the typed answer), Enter goes
  to the next open question (wrapping), and Esc leaves the text field. On touch, a horizontal drag
  over 48 px that is 1.5× more across than down also steps (`touch-action: pan-y`).
- **Slide:** the new panel enters 28 px from the side of travel, with a fade, over 220 ms
  (`cubic-bezier(.2,.8,.2,1)`). Under `prefers-reduced-motion` it swaps instantly. The outgoing
  panel is not animated, so the card height is never measured twice.
- **Auto-advance:** page only. On the first pick of a single-choice question, the card moves to
  the next open question (or Review) after 400 ms, if the user is still on that question. It does
  not advance when the user changes a pick, for multi-choice, or for a typed answer. It does not
  run on a chat card, which advances after "Send answer" instead.
- **Typed answer:** a row in the radiogroup, as today. Enter in the field means "next open
  question"; Shift+Enter is not needed (single-line `input`).
- **Review step (page):** one row per question (number, question, answer or "Not answered ·
  Answer"). A row jumps to its question. Below the list: "Your Send below posts N answers. The open
  question stays for later." and a **Go to Send** pill that scrolls to and focuses the composer.
  No Send button on the card: DESIGN.md's One Send rule stays.
- **After the page Send:** the Sent card lists the answers (as today). While the send is held or
  waiting, the block shows the read-only summary list (the Review rows, locked, with checks). A
  partial send keeps the stack, with sent steps locked. The stack opens on the first open question.
- **Chat card:** the same strip without Review. Each question has its own "Send answer" (as today).
  After the send succeeds, the step turns sent and the card moves to the next unsent question.
  When every question is sent, the card collapses to the summary list.
- **Needs-you edge tab / navigator:** a `question` item jumps to its block **and** selects that
  question, then focuses its first option (the selected one if any). Esc and back still work.
- **A question changes on screen:** the selection is tracked by **question id**, never by index.
  A changed question does not move the view. If the user is on it, it re-renders in place with a
  "Changed" pill and the old wording struck out ("Your pick was cleared"), and the step gets the
  cobalt dot. A question removed while selected → select the next question by the old order (else
  the previous one, else Review). Added questions → new steps. Reorder → the selection stays on
  its id.
- **390 px:** steps are 36×40 px tap targets with 26 px circles. Beyond 8 steps the strip
  scrolls, with edge fades, and keeps the current step centred. Back/Next stay in one foot row.

## Accessibility

- The strip is `role="tablist"` (aria-label "Questions") with `role="tab"` steps (`aria-selected`,
  `aria-controls`). Roving tabindex: one tab stop. ←/→ move between tabs inside the strip. The
  panel is `role="tabpanel"`, labelled by its tab.
- Options become `role="radio"` in a `role="radiogroup"` (`role="checkbox"` in a `group` for
  multi), labelled by the question heading. Today they are `aria-pressed` buttons. ↑/↓ move
  between options. ←/→ are kept for changing question; this differs from native radio groups on
  purpose and is documented in the keys hint.
- A visually hidden `aria-live="polite"` region announces "Question 3 of 4: …" on each move.
- Focus: a keyboard or edge-tab move focuses the first option (or the selected one). A tap keeps
  focus where it is. A move by swipe or auto-advance does not steal focus from the composer.
- Number keys act only when focus is inside the card and not in a text field. The listener is on
  the card root, never `window`.

## Component and state changes (status-hub `src/ui`)

| File | Change | Size |
|---|---|---|
| `components/Ask.tsx` | Split up. `AskStack` becomes the stack shell (strip, viewport, foot). `AskBody` stays the one-question body; options get radio roles and a roving tabindex. `AnswerRow` is reused by the summary. | −120 / +60 |
| `components/AskSteps.tsx` (new) | The tablist: step states, review step, scroll-into-centre, keys inside the strip. | ~90 |
| `components/AskReview.tsx` (new) | Review rows and the "Go to Send" note; the same rows, locked, are the after-send summary. | ~70 |
| `ask-stack.ts` (new, pure) | `stepStates(block, actions)`, `nextOpen(ids, states, from)`, `reselect(prevIds, nextIds, selected)` for removals and reorders, `askKeyIntent(e, zone, options)` . | ~110 |
| `createAskStack.ts` (new) | Per-block signals: `selected` (id or `"review"`), `dir`, the auto-advance timer, the changed map (`id → previous question text`, taken from the last rendered `AskSpec` when its fingerprint changes). Swipe handler. | ~90 |
| `components/Navigator.tsx` | `jumpToBlock(id, question?)`: dispatches `status-hub:reveal-question` `{ block, question }` before it focuses. | +15 |
| `attention.ts` / `EdgeTabs.tsx` | Pass `question` on `question` items (the key already carries it). | +5 |
| `drafts.ts` | `dropStale` returns the dropped keys, not only a count, so the stack can mark those steps as changed. | +10 |
| `card.tsx` | After a successful `submitAnswer`, advance to the next unsent question. Collapse when every question is sent. | +15 |
| `theme.css` | `.ask-step*` states, the slide keyframes inside `@media (prefers-reduced-motion: no-preference)`, and the strip fade. Tokens only (`lint:design`). | +60 |
| `DESIGN.md` | Cards § Ask: one at a time, steps, Review, auto-advance rule, changed state. | +10 |

Where the state lives: drafts stay in `drafts.ts`, as today (localStorage, keyed by
`answerKey`). The stack's `selected` is UI state only. It is kept in `sessionStorage`, per block,
so a live re-render or a reload keeps the user's place.

## Tests (bun test + happy-dom, `test/`)

- `ask-stack.test.ts` (pure): `nextOpen` wraps and skips drafted and sent questions. `reselect`
  handles a removed selected question, an added question and a reorder. `stepStates` covers
  open, draft, sent and changed. Key intents: digits up to options+1, J/K/arrows, Enter, and
  nothing while typing or during IME composition.
- `ask-stack.dom.test.tsx`: renders a 4-question block with page actions. Pick on question 1 →
  after 400 ms question 2 is selected. Re-pick on question 1 → no advance. Review lists the
  drafts. The navigator reveal event selects question 3 and focuses an option. A new block version
  with a changed question 3 while it is selected → the Changed pill shows and the selection stays.
- `card.test.ts`: send question 1 → the card shows question 2; send all → the summary shows.
- One Playwright check at 390×844 (swipe and reduced motion), if the repo has a browser check.
  Otherwise test it by hand on an iPhone and record the result in the PR.

## Risks

- **← / → in a radiogroup** differs from the ARIA radio pattern. Screen-reader users in browse
  mode are not affected; the change is documented. Fallback: steps by J/K only.
- **Auto-advance surprises** someone who wanted to re-read. The 400 ms delay, first-pick-only
  rule and a one-tap Back limit this. Telemetry is not available, so watch feedback.
- **Hidden questions** are easy to miss. The step strip, "N of M ready", the Review step and the
  Needs-you count all show them. The page Send stays allowed with open questions (as today).
- **Swipe vs horizontal scroll** in a wide option label or code: ignore swipes that start in an
  input or a scrollable element.
- **The changed wording is lost on reload:** the previous text is in memory only. After a reload,
  the dropped-draft notice (today's) covers it.

## Size

About 450 lines added and 120 removed, in one PR. Roughly 1 day including tests and an iPhone
check.

## Open questions for the user

1. Auto-advance on the first single-choice pick: keep (recommended), or never?
2. Should the Review step's "Go to Send" only focus the composer (recommended), or send directly
   (that would break the One Send rule)?
3. Would a dash pager be better than numbered steps?
