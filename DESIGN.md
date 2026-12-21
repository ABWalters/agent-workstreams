# Status hub design (v2)

One visual language for the viewer and the chat cards. Mocks: `design/mockups.html` (screens) and
`design/board.html` (components and Updates variants). Tokens: `design/tokens.css`, in
`src/ui/theme.css`. Earlier exploration boards (rejected options, plans, shots) are in
`docs/design/`.

## Rules kept from v1

- **Tokens are the only colours.** shadcn/ui names stay (`--background`, `--card`, `--primary`,
  `--muted`, `--border`, `--destructive`) plus the `--state-*` colours. No arbitrary values;
  `bun run lint:design` still enforces it.
- **Colour is never the only cue.** Every status pill has a dot and a word.
- **Cards are the viewer's components.** Ask, ActionRequired, Notification and Finished look the
  same in chat and on the page; chat cards have no comment layer and send at once.
- **One Send.** On the page, every answer, tick, comment and reply is a draft (kept in localStorage
  per workstream) until the composer's single Send posts one batch. An Asks group's Review step has a
  button for that same send: it posts the page's whole batch, with the same undo hold and Sent card.
  It is one send, not a second one. A chat card has no Review step; each of its questions is sent on
  its own.
- **Restricted MDX only**, listed in `src/mdx/mdx.ts`.

## One status, one orb

- **One status everywhere.** A workstream shows one display status, derived by `displayStatus`
  (`src/hub/turn.ts`) from the stored state and whose turn it is: Finished, Blocked, Waiting on you,
  With agent (with "since" time), or Active. The page header, Home cards and tabs, pills and the
  Today rail all read it. A page never shows a stored state beside it, and "Waiting on you" never
  shows while the turn is with the agent.
- **Orbs mark identity, not state.** An orb appears only in the brand mark (top left) and on Home's
  workstream cards, where it also shows motion. Page titles, status pills and needs-you badges
  never carry an orb.
- **Pills use a dot.** A status pill or badge has a small 8px dot in its tone, then the word:
  needs you `--agent` (cobalt), with agent `--foreground` (ink), blocked `--state-blocked`,
  finished `--tone-done-bar`, active `--state-active`. Icons from Lucide are an alternative where
  a pill already has one.

## New in v2

- **Content reads on white.** Page and card surfaces are white (`--background`, `--card`); `--muted`
  `#f4f4f5` is the only grey fill, for pills and tracks. No page or section has a tinted fill: tint
  belongs to state marks (a pill, a change mark, a tone bar), never to a panel. Ink is warm grey
  text (`--muted-foreground` `#6b6e76` on white). The `.dark` block stays unused.
- **Serif carries meaning, sans runs the UI.** Newsreader for the brief headline, page title,
  block headings, the "Today" heading and questions (`--text-display`, `-title`, `-heading`,
  `-lede`). Hanken Grotesk for body, rows and controls. Body text is never serif.
- **Headline with a muted second half.** "3 need you. _5 moving._"; "Finished. _Smoke done in 6
  minutes._" The first half is the fact, the second the context.
- **Pills for controls.** `--radius-pill` buttons. Primary is ink (`--primary`) and commits a
  decision; its label names the outcome ("Start 2 steps · 1 for you"), never "OK" or "Submit".
  Secondary is outlined (`--border-strong`).
- **Cobalt is the agent's colour, and only the agent's (Palette 2, Ink & cobalt).** `--agent` marks
  things that pass between you and the agent: the node mark, the needs-you sliver, the agent's draft,
  and the Send that wakes the session. `--state-waiting` is an alias. Do not use it for decoration or errors.
- **Our mark.** A small node graph (one hub, three spokes), inline SVG, `currentColor`.
- **Tones for time-based items.** `--tone-{neutral,attention,done}` plus `-bar`: neutral =
  progress, attention = needs you or blocked, done = shipped or finished. Change notes ("was X,
  now Y") go in the meta line, not the text.
- **Updates feed = U1 rail.** "Today" serif heading plus muted date, time column, a line with
  dots coloured by tone, your own actions as a ring. Latest 3, then "Show N earlier". Home rows,
  chat cards and phone use U4 (one latest line).
- **Workstream cards.** Each workstream is a card: state tile, title, a status pill, and an outline
  needs-you badge pinned right; summary and time on the second row, latest note below. Home shows
  one group at a time behind segmented pill tabs (Needs you · Moving · Idle), kept in the URL hash.
  Idle is the finished work. A card never holds a question, option or Send: it links to the
  workstream, where questions are answered.

## Activity and Needs you (two indicators, each fact once)

The header holds only "‹ Workstreams", the title and one status pill. There is no "N need you" pill,
no "N updated · Mark all seen" chip and no edge cards. Two indicators carry those facts.

- **Activity: the dot, top right, on Home and every page.** A 30 px dot in a 44 px target, at
  `top: safe-area-inset-top + 4px`, `right: max(10px, safe-area-inset-right)`. Grey when quiet, an
  ink count when unread; once content scrolls under it, it gets a white disc and the float shadow.
  Tap it (or press `t`) to open a card: a popover from the dot on a wide screen, a sheet under it on
  a phone. It lists one row per workstream (newest first, at most 8): the title, time, the latest
  agent note (or "Finished."), "2 new · 1 updated" in cobalt, a tone dot, and a link to the page. An
  unread row has an ink dot and a heavier line. **Mark all seen** marks every unread workstream's
  blocks seen. With nothing to show it says "Nothing new." An outside tap, Escape or a swipe up
  closes it. Unread is the seen-state of `seen.ts` (a workstream with unseen blocks); there is no
  second model. A workstream never opened here is not unread.
- **Needs you: the sliver, right edge, pages only.** A 10 px cobalt pill, centred between the top
  row and the bottom bar, one 4 px dot per open question or action on this page (an Asks group's
  questions count one by one; a drafted answer leaves). It sits in the page margin, so it covers no
  text. One tap opens numbered 44 px stops, each with the question as a one-line preview; a tap on a
  number scrolls to that question and focuses it (an Asks group opens at that step). The tap on the
  sliver only opens the stops, and there is no drag-to-jump: the bar's **Answer** and **Next** are the
  one-tap jump. The stops close on an outside tap, Escape, 24 px of scroll or after 6 s.
  From 760 px the stops are always shown at the right, 16 px in, with a hover or focus tooltip of the
  question and its key (`n` jumps to the next open question); the page column keeps an 80 px gutter.
  The sliver slides off right and goes inert while the keyboard, a comment or thread sheet or the
  Activity card is open. It is absent on a finished page. When the last question is answered it
  shows a done-tone "All clear" for 1.6 s and leaves. A polite live region says "New question: ..."
  and "All clear". Reduced motion drops the slides and fades.
- **Phone top row.** A page's top row is one "‹ Workstreams" link (back and brand in one); from 640 px
  it is the brand and the page keeps "All workstreams".

## Commenting (GitHub's placement and flow)

1. Hover a block: a "+" appears in the left gutter.
2. Click the "+" or select text: a comment box opens under the block (selection quoted).
3. **Add comment** holds it as pending (dashed, "Pending" pill, editable); **Send now** sends it
   alone.
4. Pending comments ride in the reply composer: a "N pending" chip and one ember Send ("Send 2
   comments", or "Send reply + 2 comments" once you type). One Send is one wake.
5. Sent comments become an inline thread under the block; the agent replies in place. The foot
   says "Delivered · session woken" or "Saved · the session could not be woken".

## Commenting with a finger (`pointer: coarse`)

A phone has no hover, so there is no "+" and no pop-up. Tap a block, then act from the bottom.

- **Tap a block** to select it (a 2 px cobalt ring). Taps on links, buttons, inputs, Ask options,
  summaries and frames keep their own meaning; a drag or a long press is a scroll or a text
  selection, never a tap. Tap again, tap away or press × to let go.
- **Select text** with the native handles. The quote becomes the target (after 250 ms); we draw
  no menu of our own, so iOS's Copy and Look Up keep working.
- **Action bar** replaces the reply bar while a target is set: what is targeted, a cobalt
  **Comment** (44 px) and, for a quote, **Quote in reply**.
- **Comment sheet** holds the Composer (`bare`): a bottom sheet on the visual viewport, lifted above
  the keyboard (`--kb`, from `visualViewport`), 16 px field, mic and image input, **Add comment**. Add only: a comment is
  held and goes with the page's one Send. The scrim closes it unless text is typed.
- **Chips under a block** replace inline cards: a dashed chip per pending comment, one chip for the
  thread ("2 comments · 1 outdated"). A chip opens the **thread sheet**: Pending (Edit, Delete),
  Sent, Outdated and resolved folded, **Add a comment**. The "N pending" chip in the bar opens the
  same sheet for every pending comment on the page.
- Fine pointers keep the hover "+" and the selection pop-up, unchanged.
- Not built yet (no such blocks on this branch): line targets in diffs and spots on images. Diff
  rows are 44 px tall on touch when the code-diff blocks land.

## Composer and feedback

- **One Composer.** Every place the user types a message uses the one `Composer`
  (`src/ui/components/Composer.tsx`): Home's start card, the reply bar, the comment box and sheet,
  and a typed answer in an Ask. It is a card: an optional header row (Home's **To** row, the
  "N pending" chip), the message box (grows to about six lines, 16 px), thumbnails of attached
  images, then a toolbar: **attach image** and **mic** at the left (44 px each), the primary action
  at the right. The caller sets the header, placeholder and action; nothing else differs, so the
  two never drift into lookalikes. Where the surface is already a card (a sheet, an Ask row) it
  draws `bare`. Where the pointer is coarse, attach opens a two-item menu (Photo library, Take a
  photo); otherwise it opens the file picker. A pasted image attaches too.
- **Images on a message.** Up to 4 per message. Each is shrunk (longest side 1600 px) and
  re-encoded as JPEG in the browser, then uploaded as a hub asset as soon as it is picked; the
  draft holds only the asset names, so a reload keeps them. A thumbnail is 64 px with a 44 px
  remove target on its corner. One still uploading, or failed (offline), shows "Uploading…" or
  **Retry** and keeps the primary action off until it is retried or removed. Errors (not a
  picture, over 30 MB picked, a fifth image) show under the thumbnails in `--destructive`. Sent
  cards, the thread and the request card show 56 px thumbnails that open the full picture. The
  composer adds no motion, so reduced motion needs nothing extra; Home's card and sheets sit on
  the visual viewport and lift above the keyboard (`--kb`).
- **One bottom bar, one primary action**. The page ends
  in the Composer: the reply field with its tools, the CTA on the right, always in the same
  place. The CTA is the page's only next action; nothing else (Sent card, Needs-you sliver) repeats it.
  It changes with the state, by `barState` in `src/ui/bar.ts`:

  | State                                         | CTA                                                 | Beside it          |
  | --------------------------------------------- | --------------------------------------------------- | ------------------ |
  | Questions open, nothing staged                | **Answer N** (cobalt): jumps to the first           |                    |
  | Answers staged, questions remain              | **Next** (cobalt): jumps to the next                | **Send 2 answers** |
  | Something written, or nothing left to answer  | **Send …** (ink)                                    | "N pending" chip   |
  | Nothing for you here (held, waiting, receipt) | **Next: <title> · N need you** (cobalt)             |                    |
  | Nothing for you here or anywhere              | **All clear · Back to Home** (ink)                  |                    |
  | Finished page                                 | **Next** or **Done · back to Home**; no reply field |                    |
  | A send was not delivered                      | disabled Send; the retry is on the Sent card        |                    |

  The bar keeps its CTA in the same place in every state, so nothing moves, and the keyboard lifts it
  (`--kb`). A change of CTA blurs the new one in over 200 ms and a press springs (92%, 103%, rest);
  reduced motion fades over 120 ms and does not spring. Send's tooltip says what goes ("Sends: 2
  answers, 1 comment and your reply"). Counts change in place without a move.
- The reply bar is the Composer (see above): attach, mic, send. The "N pending" chip is its header.
- The agent's draft (C15) is the composer prefilled: "Agent's draft · To <workstream>".
- After a send on a page, no toast: the Sent card takes the top of the content and holds the undo
  (see Sent card). Chat cards keep the dark toast (`--overlay`) at the bottom centre: "✓ Sent to the
  agent · Undo", about 5 s. Undo holds the wake for that time.

## Cards

- **Ask:** serif question, options as rows with a radio, agent recommendation in ember, ink
  primary naming the choice; answered shows a filled circle and "You chose … · woke the agent".
- **Asks group:** one question at a time. A numbered step strip sits above it: a circle per question,
  and on the page a Review step after them. A step is open (ring and number), drafted (grey fill and
  check), sent (white and check), or changed (cobalt dot); the state is also said in words. Back and
  Next sit in the foot; Next reads Review on the last question. Keys: arrows and J/K step, digits
  pick, the number after the last option opens the typed answer, Enter goes to the next open question.
  A pick never moves on by itself. A question that changes while it is on screen re-renders in place
  with a "Changed" mark. Review lists every answer; a row opens its question.
- **Proposed steps:** check circle, title, "owner · when" meta; untick to leave a step out;
  approving starts the agent steps and turns "You" steps into ActionRequired items.
- **ActionRequired:** the same row anatomy on a white card; the state shows on the check circle;
  "Mark done" ink pill.
- **Finished:** on a page, a hero card at the top and the page's only status. A faint done-tone
  wash, a ring and a check drawn in once (ring, then check, then one faint halo; once per tab
  session for each finish, reduced motion shows it whole), serif "Finished.", the one-line summary
  (shown here, not under the title), and "22:59 · took 2 h 14 min" in muted caption. A finished
  page is read only and has no other status text: no status pill, Needs-you sliver, Activity change marks, "Mark all seen",
  Earlier-version link, Sent receipt, reply composer or gutter "+". The bottom bar holds only the
  next-workstream prompt (or "All clear"). In chat the Finished block is the plain white card with
  a check.
- **Sent:** the Finished card's sibling, at the top of a page. Serif "Sent." with the wait in muted
  words ("With the agent for 12 min."), then what was sent, one line each, and "Delivered to the
  session". The undo hold is its countdown ring ("Sending… Undo for 5 s."). A send that could not
  be delivered shows an alert, "Not delivered", the items kept and "Try again". The card stays
  until the agent first writes after the send; then it is one receipt line. The cobalt stamp under
  "Sent." is drawn once, when the hold ends in that page; reload shows the word plain. It is
  decoration, never a link. Reduced motion shows the stamp whole and the ring as a number only.
- **Nudge:** a quiet pill, `min-h-11`, hairline border (`border-strong`), no fill: "Idle 2 h · Nudge".
  It sits under the summary on a stale Home card and beside the status pill on a stale page, never
  in the bottom bar. After a tap it reads "Nudged 00:12" in muted text and is disabled until the
  hub takes another (10 min). A failed nudge turns the border ember and reads "No agent listening ·
  Try again". A finished page has none.
- **Fold:** while a send waits, and on a Finished page, the blocks sit under the card, behind one
  rule and a "Show the page as you sent it · N blocks" pill (the Updates "Show N
  earlier" pill; "Show the page · N blocks" when Finished, with every block folded and the
  Earlier-version link inside). Collapsed, they are inert. A block that needs you (an open Ask or action) never folds. A failed
  send does not fold the page. A jump from the Needs-you sliver opens the fold. The agent's first write ends the fold.
  A closed fold paints nothing: no heading, gutter mark or change mark of the folded blocks shows
  over the pill or the time.

## Markdown

- **Links are cobalt text with a hairline underline.** `--agent-ink`, a 1px underline in a 38%
  tint of `--agent` that fills in on hover (text goes to `--agent`), and a faint press. This is the
  one use of cobalt beyond the agent's own marks: a link is a hand-off to the world. A web link
  that leaves the app carries a small raised arrow and opens in a new tab; anchors and in-app links
  have no arrow. Focus shows the usual 2px cobalt ring.
- **Alerts are state marks, not panels.** A 4px left bar, a quiet tint, an icon and a title, so
  colour is never the only cue. Note is neutral, Tip `--tone-done`, Important `--tone-attention`
  (cobalt, for what the reader must act on), Warning `--tone-warn` (amber) and Caution
  `--tone-caution` (the destructive red). Tokens: `--tone-warn[-bar]`, `--tone-caution[-bar]`.
- **`<details>` is a bordered row**, not a tinted panel: a chevron that turns, the summary in
  medium weight, the body below. It eases open where the browser supports animating its content
  box; reduced motion opens it at once.
- **Headings show a `#` anchor** on hover or focus (faint always on touch). Footnotes sit under a
  hairline at the end of the block, each with a back arrow. Tables use a semibold header and
  hairline rows; a wide one scrolls sideways. Task items use the same check square as other
  checklists. Diagrams scroll sideways in their frame instead of shrinking.
