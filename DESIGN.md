# Threadwrangler design (v2)

One visual language for the viewer and the chat card. Mocks: `design/mockups.html` (screens) and
`design/board.html` (components and Updates variants). Tokens: `design/tokens.css`, in
`src/ui/theme.css`. Earlier exploration boards (rejected options, plans, shots) are in
`docs/design/`.

## Rules kept from v1

- **Tokens are the only colours.** shadcn/ui names stay (`--background`, `--card`, `--primary`,
  `--muted`, `--border`, `--destructive`) plus the `--state-*` colours. No arbitrary values;
  `bun run lint:design` still enforces it.
- **Colour is never the only cue.** Every status pill has a dot and a word.
- **Chat only points at the page.** One card (`src/mcp/card.html`), only when something needs you
  or on finish. Nothing is answered in chat: the card and its "Open" open the page. See Chat card.
- **One Send.** On the page, every answer, tick, comment and reply is a draft (kept in localStorage
  per thread) until the composer's single Send posts one batch. An Asks group adds no send of
  its own.
- **One recording row.** While recording, the composer's tools give way to one pill: discard (X),
  a live wave and the time, stop (writes the text, muted) and, where the composer sends, stop and
  send (filled ink arrow). All 44 px. Reduced motion holds the wave still.
  The app differs: see "The app's reply bar".
- **Restricted MDX only**, listed in `src/mdx/mdx.ts`.

## Chat card

"Orbit": a Home row with the thread's own orb (the `core/orb-mix` colours), grown to 112 px,
with the title, a "N need you" badge, the first open question or task in serif, what else waits
and how many blocks are new, and "Open". One moon circles the orb per open item, solid for a
question and hollow for a task, eight at most. Finished: a green ring and check, "Finished." with
the summary, the time and how long it took. Title and question stop at two lines, so it never
scrolls. Under 480 px the orb shrinks and the badge moves under the title. Once on arrival the
ring draws and the moons land, then the orb breathes; reduced motion shows it still. It has its
own light and dark colours, following the host's theme, and carries Newsreader and Hanken Grotesk
inside the document, because a sandboxed view cannot load them.

## One status, one orb

- **One status everywhere.** A thread shows one display status, derived by `displayStatus`
  (`src/hub/turn.ts`) from the stored state and whose turn it is: Finished, Blocked, Waiting on you,
  With agent (with "since" time), or Active. The page header, Home cards and tabs, pills and the
  Today rail all read it. A page never shows a stored state beside it, and "Waiting on you" never
  shows while the turn is with the agent.
- **Orbs mark identity, not state.** An orb appears only in the brand mark (top left) and on Home's
  thread cards, where it also shows motion. Page titles, status pills and needs-you badges
  never carry an orb. **One exception: a page while it opens** (see Opening a page), where the
  thread's orb draws the loading line and is gone once the page is there.
- **Pills use a dot.** A status pill or badge has a small 8px dot in its tone, then the word:
  needs you `--agent` (cobalt), with agent `--foreground` (ink), blocked `--state-blocked`,
  finished `--tone-done-bar`, active `--state-active`. Icons from Lucide are an alternative where
  a pill already has one.

## Opening a page

"One line" (`docs/design/2026-12-23-page-loader/`): the thread's orb draws the rows of the page
in one stroke where the text will be, goes back up the margin and draws them again, so it never
stops at a false "90%". The title shows at once when Home knows it. The web and the app share the
line and the timing (`packages/core/src/loader-line.ts`, `opening.ts`).

- **0.3 s** of nothing first; then the line fades in. A quick page shows no loader.
- **5 s:** "Still opening. The server is slow to answer." and an outlined "Try again"; the line goes on.
- **20 s or an error:** the orb stops part way, loses its colour and the line ends there. "This page
  did not open." (or "You are offline.", which reopens by itself) with "Try again" and the way out:
  back to Home on the web, "Change server address" in the app.
- **Arrival** wins at once: the line reels into the orb and the content comes in. On the web the
  orb lands on the status dot; a finished page has none, and in the app it fades.
- **Reduced motion:** a still line, "Opening…", 120 ms fades.
- Only the first open uses it; a live update never does. Dark: the track is `--loader-track` (the
  side panel); the app is light only.

## New in v2

- **Content reads on white.** Page and card surfaces are white (`--background`, `--card`); `--muted`
  `#f4f4f5` is the only grey fill, for pills and tracks. No page or section has a tinted fill: tint
  belongs to state marks (a pill, a change mark, a tone bar), never to a panel. Ink is warm grey
  text (`--muted-foreground` `#6b6e76` on white). The `.dark` block stays unused. The side panel
  (`/panel`) is the exception: it follows a dark system, with its own values in `theme.css`.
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
- **Our mark.** A small node graph (one server, three spokes), inline SVG, `currentColor`.
- **Tones for time-based items.** `--tone-{neutral,attention,done}` plus `-bar`: neutral =
  progress, attention = needs you or blocked, done = shipped or finished. Change notes ("was X,
  now Y") go in the meta line, not the text.
- **Updates feed = U1 rail.** "Today" serif heading plus muted date, time column, a line with
  dots coloured by tone, your own actions as a ring. Latest 3, then "Show N earlier". Home rows,
  the phone uses U4 (one latest line).
- **Thread cards.** Each thread is a card: state tile, title, a status pill, and an outline
  needs-you badge pinned right; summary and time on the second row, latest note below. Home shows
  one group at a time behind segmented pill tabs (You · Agent), kept in the URL hash. Finished
  threads sit at the bottom of You, under a "Finished" heading, and are not counted there. A card
  never holds a question, option or Send: it links to the thread, where questions are answered.

## The desk (wide screens, web)

From 860 px Home is the desk (`src/ui/desk/`); below that it is the phone layout, which the desk
does not change. The list stays on the left (brand, tabs, filter, one 49 px row per thread with
bold for unread, the start composer at its foot), the middle column shows Today, and from 1280 px a
right pane shows what is with the agent and what is coming back. The panes are fixed and the middle
scrolls with the window. Widths: 320 px list from 860, 340 and 300 from 1280, 440 and 440 from
1640. Pane edges are 1 px borders; no pane is tinted.

A row opens its page in the middle without a reload, and the list stays where it is. The page keeps
its own one bar (without the brand, which the list has) and scrolls with the window. From 1280 px
the right pane lists the page's questions, its unread changes and the session's other threads,
and the numbered stops are not drawn. Putting a page away opens its neighbour, with Undo. `[` or the
header button hides the list, and the browser remembers it.

Keys (the right pane names them): `J` and `K` move along the list (beside an open page they open the
next or previous one), `Enter` opens, `Esc` goes back to Today, `1` to `9` answer the first open
question, `N` goes to the next one, `R` writes a reply, `⌘↵` or `Ctrl+↵` sends and opens the next
with Undo, `S` snoozes, `E` archives, `Z` undoes, `C` starts a thread. A field keeps every key,
and so does a focused question card (there `J` and `K` step through its group). The Send button does
not move you on.

## Activity and Needs you (two indicators, each fact once)

A page's header holds only its bar, the title and the description. There is no "N need you" pill,
no "N updated · Mark all seen" chip and no edge cards. Two indicators carry those facts, and what
changed on a page is marked on the page itself (Changes, below).

- **Activity: the dot, top right, on Home and every page.** A 30 px dot in a 44 px target, at
  `top: safe-area-inset-top + 4px`, `right: max(10px, safe-area-inset-right)`. Grey when quiet, an
  ink count when unread; once content scrolls under it, it gets a white disc and the float shadow.
  Tap it (or press `t`) to open a card: a popover from the dot on a wide screen, a sheet under it on
  a phone. It lists one row per thread (newest first, at most 8): the title, time, the latest
  agent note (or "Finished."), "2 new · 1 updated" in cobalt, a tone dot, and a link to the page. An
  unread row has an ink dot and a heavier line. **Mark all seen** marks every unread thread's
  changes read. With nothing to show it says "Nothing new." An outside tap, Escape or a swipe up
  closes it. Unread is the server's read record (a thread with unread changes); there is no second
  model. A thread never opened is not unread.
- **Needs you: the sliver, right edge, pages only.** A 10 px cobalt pill, centred between the top
  row and the bottom bar, one 4 px dot per open question or action on this page (an Asks group's
  questions count one by one; a drafted answer leaves). It sits in the page margin, so it covers no
  text. One tap opens numbered 44 px stops, each with the question as a one-line preview; a tap on a
  number scrolls to that question and focuses it (an Asks group opens at that step). The tap on the
  sliver only opens the stops, and there is no drag-to-jump: the bar's **Answer** and **Next** are the
  one-tap jump. The stops close on an outside tap, Escape, 24 px of scroll or after 6 s.
  From 760 px the stops are always shown at the right, 16 px in, with a hover or focus tooltip of the
  question and its key (`n` jumps to the next open question); the page column keeps an 80 px gutter
  (on both sides from 1024 px, so it stays centred).
  The sliver slides off right and goes inert while the keyboard, a comment popover or the
  Activity card is open. It is absent on a finished page. When the last question is answered it
  leaves with no pill. A polite live region (not visible) says "New question: ..." and "All clear".
  Reduced motion drops the slides and fades.
- **Queue.** Everything that needs you, in the order Next reads it. A page keeps its place when
  you answer it.
- **Phone top row.** A page's bar keeps the dot's corner free.

## Top bar and the owning session

- The top bar sits in the same column as the content under it: Home's width on Home, the reading
  column on a page, its earlier versions and Settings.
- A thread page has one bar, never two rows: back and brand, status pill (not on a finished page), the owning session
  ("title · project", truncated; "ended" or "status unknown" stays visible; else "No session"),
  previous and next in the queue (44 px each, disabled at the ends, no wrap) and the ⋯ menu. Below it come the title, then the description. On a phone the brand is its mark,
  the pill sits over the session name, has no time and "New page" is left out. The native app draws
  back, previous, next and the menu itself,
  and keeps the status and the session.

## Message

An email or chat draft is a card, like a question, because it needs you: recipient always in full,
then subject and text, and one line saying who will send it. Approve (primary), Edit, Reject and
Skip stage a decision for the page's one Send. Edits and later changes are marked word by word.
Where the agent cannot send, the primary button opens your own app. Sent, rejected and skipped
messages become one row with Show.

## Work in progress

A plain list between rules, never a card: title, one line, and the time running at the right. A
spinner that stands still under reduced motion. It asks nothing, takes no comments and shows no
change mark; the result that replaces it shows as Updated. When it may have stopped, the spinner
stops, the time becomes a start time and one line over the list offers Nudge, or "Hand to a
session" when the session has ended.

## Changes since you last read

The server keeps what you last read of each block, so every device shows the same marks. A change is
text that differs from it: every edit is marked, and an edit taken back is not.

- **Mark.** A 3px cobalt bar 10px left of the text at every width, and one line in the gap above the
  block: a "New" or "Updated" badge, the time, and "Show changes". Nothing on the page moves, and the
  bar never animates.
- **Read.** The end of the block stays in view above the reply box for 2 to 6 seconds, by its length.
  Off screen never counts; a block taller than the screen needs only its end; a hidden app waits.
  The badge turns to an outline with a tick, fades after 4 s and is gone. The bar turns pale and
  stays. Pressing the bar brings the line back, with "Mark unread".
- **How long.** The pale bar ends at the next round: what the agent writes after your next send.
- **Show changes.** Added words are tinted and underlined, removed words grey and struck through,
  inside paragraphs, lists and table cells. A heavy rewrite, a changed card, diagram or code block
  shows Before and Now instead: side by side on a wide screen. A line says when you last read it.
- **Removed.** The blocks removed from one place share one slim line there, with the margin bar.
  One block: "Removed", its name and "Show". More: "N removed" and the names; the line opens a
  list, and each row opens its old text. They are read as one, open or closed. "Mark unread" is in
  the opened line and marks them all; the changes list still does single blocks, and a name there
  opens the list at that row. The line goes when you leave.
- **New page.** A page never opened gets one "New page" badge by the status, and no block marks.
- **N changes · Next.** A white pill above the reply box, left. "Next" (or `u`) puts the next unread
  change at the top; the count opens the list with "Mark all read" and "Mark unread". At zero it says
  "All read", then leaves. It hides under the keyboard or a sheet. A finished page has no marks.

## Requirements

A ` ```gherkin ` fence, set as type to be read, not as a file: no card, no sign-off, no
progress ([board](docs/design/2026-12-25-requirements/README.md)).

- **Rule** is a serif headline, its note muted under it. **Scenario** is a semibold line.
- **Steps** have their keyword small and muted in a right-aligned 46px column, so the sentences
  make one straight edge and wrap under themselves. A new Given, When or Then adds a little air.
  Bold marks only what sets a scenario apart.
- **Long** (three rules or more): a count with "Open all", and each scenario folded to its name and
  its first Then, between hairlines. One being commented on or with marked changes stays open.
- **Wide** (the block is 600px or more): the rule hangs in a column of its own.
- Each rule, note, scenario and step is a piece that takes comments. Pictures and context are
  ordinary blocks and Markdown around it, never drawn inside it.

## Commenting (GitHub's placement and flow)

The target is a **piece** of a block: a heading, paragraph, list item, table, code fence, diff,
quote, callout, collapsible section, diagram, picture, card, or a requirement's rule, scenario or
step. A block of one piece is its own target.

1. Hover a piece: a "+" appears in the left gutter beside it (the innermost piece only).
2. Click the "+" or select text: a popover opens under the piece with the comment box (selection
   quoted). The comment carries the piece's kind, number, heading and opening words to the agent.
   Comments on a whole block, or on a piece that has gone or changed, count under the block.
3. **Add comment** holds it as pending (dashed, "Pending" pill, editable).
4. Pending comments ride in the reply composer: a "N pending" chip, which steps through them, and
   one ember Send ("Send 2 comments", or "Send reply + 2 comments" once you type). One Send is one wake.
5. A piece with comments shows a small count (dashed while something is pending, a tick once
   resolved). The count opens the popover: each comment with the agent's replies, **Resolve** and
   **Reply**, then **New comment**. A reply is pending and goes with Send; Resolve is immediate,
   offers Undo and wakes nobody.

## Commenting with a finger (`pointer: coarse`)

A phone has no hover, so there is no "+". Tap a piece: with no comments the box opens with the
keyboard; with comments the popover shows them first. A tap elsewhere closes only an empty box.
Ask options, links and buttons keep their own tap. Selecting text offers **Comment** and **Quote in
reply** below the selection. While the box is open the reply bar is away.

In the iOS app the page keeps the taps, highlights and comments, and the app draws the box: a card on
the keyboard with an arrow to the piece, which the page scrolls just above it. **Comment**, **Quote
in reply** and **Copy** are in the selection menu.

## Attached files

- A file is a compact row where the text names its path: icon, title, one quiet line, a "New" or
  "Updated" badge. Rows next to each other join. Inside a sentence it is a link with a dot. Never a
  preview. Files the text never names sit under "Other files" at the end of the page.
- The reader covers everything, with a close cross, the title and the files button. Markdown renders
  as a page block, so change marks, comments and comments are the page's own.
- "Send" shows in the reader only once a comment waits.

## Session filter (Home)

- A 40 px round button at the end of the tabs row, with an ink count when on. Ink, never cobalt.
- While on, one line under the tabs: "N sessions: names" and **Clear**. It never wraps.
- A popover on desktop, a bottom sheet on a phone; ticks apply at once. A line under the list says
  how many need you in other sessions.

## Collapsible headings (page)

- A section ends at the next heading of the same or a higher level and never leaves its block.
- The chevron follows the title: on hover or focus with a mouse, always on touch and when closed.
  Shift-click folds every heading of that level.
- A closed row shows comments, pending and "N updated". Open questions and steps never fold.
- # links, footnotes and Needs-you jumps open what they point into. Remembered per thread.

## Composer and feedback

- **One Composer.** Every place the user types a message uses the one `Composer`
  (`src/ui/components/Composer.tsx`): Home's start card, the reply bar, the comment box and sheet,
  and a typed answer in an Ask. It is a card: an optional header row (Home's **To** row, the
  "N pending" chip), the message box (grows to about six lines, 16 px), thumbnails of attached
  images, then a toolbar: **attach image** and **mic** at the left (44 px each), the primary action
  at the right. The reply bar draws the same parts as one row (below). The caller sets the header, placeholder and action; nothing else differs, so the
  two never drift into lookalikes. Where the surface is already a card (a sheet, an Ask row) it
  draws `bare`. Where the pointer is coarse, attach opens a two-item menu (Photo library, Take a
  photo); otherwise it opens the file picker. A pasted image attaches too.
- **Images on a message.** Up to 4 per message. Each is shrunk (longest side 1600 px) and
  re-encoded as JPEG in the browser, then uploaded as a server asset as soon as it is picked; the
  draft holds only the asset names, so a reload keeps them. A thumbnail is 64 px with a 44 px
  remove target on its corner. One still uploading, or failed (offline), shows "Uploading…" or
  **Retry** and keeps the primary action off until it is retried or removed. Errors (not a
  picture, over 30 MB picked, a fifth image) show under the thumbnails in `--destructive`. Sent
  cards, the comment and the request card show 56 px thumbnails that open the full picture. The
  composer adds no motion, so reduced motion needs nothing extra; Home's card and sheets sit on
  the visual viewport and lift above the keyboard (`--kb`).
- **One bottom bar, one primary action**. The page ends
  in the Composer: the reply field with its tools, the CTA on the right, always in the same
  place. The CTA is the page's only next action; nothing else (Sent card, Needs-you sliver) repeats it.
  It changes with the state, by `barState` in `packages/core/src/bar.ts`:

  | State                                          | CTA                                                 | Beside it          |
  | ---------------------------------------------- | --------------------------------------------------- | ------------------ |
  | Questions open, nothing staged                 | **Answer N** (cobalt): jumps to the first           |                    |
  | Answers staged, questions remain               | **Next** (cobalt): jumps to the next                | **Send 2 answers** |
  | Replied, questions remain (until agent writes) | **Next** or **Home** (as below)                     | **Answer N**       |
  | Something written, or nothing left to answer   | **Send …** (ink)                                    | "N pending" chip   |
  | Nothing for you here (held, waiting, receipt)  | **Next: <title> · N need you** (cobalt)             |                    |
  | Nothing for you here or anywhere               | **All clear · Back to Home** (ink)                  |                    |
  | Finished page                                  | **Next** or **Done · back to Home**; no reply field |                    |
  | A send was not delivered                       | disabled Send; the retry is on the Sent card        |                    |

  The bar keeps its CTA in the same place in every state, so nothing moves, and the keyboard lifts it
  (`--kb`). A change of CTA blurs the new one in over 200 ms and a press springs (92%, 103%, rest);
  reduced motion fades over 120 ms and does not spring. Send's tooltip says what goes ("Sends: 2
  answers, 1 comment and your reply"). Counts change in place without a move.
- The reply bar is the Composer as **one row**, in the web viewer as in the app: at rest "Reply…"
  and the action. When the field has focus, or something is in progress (a draft, a picture, a
  recording, an error), attach slides in at the left and mic beside the action over about 200 ms,
  and the field makes room; reduced motion places them at once. The row grows only when the text
  needs more lines. Its buttons use the app's short words (below). The "N pending" chip and pictures
  sit above the row. While questions are left, their count holds the plus's place at rest and
  cross-fades to the plus, and "Answer" carries no badge.

### The app's reply bar

One row: **plus** (pictures), the message (to six lines), **mic**, the one action. Plus and mic show
only once the bar is in use, as in the web viewer. Buttons stay at the bottom as it grows. A line shows above only when there is something to say.

- Its buttons are short: **Send** and a count of all that goes, **Answer**, **Next**, or a bare
  arrow once there is a message. A screen reader hears all of it ("Send 3 answers and 2 comments").
  A second action is a small outlined count ("2 ↑").
- While recording, each place keeps its meaning: plus becomes discard, mic becomes stop, Send stays
  Send and sends directly.
- A spoken comment's box closes on **Add**. The comment waits under its block until its words
  arrive, and Send waits for them.
- Words only go into their own comment box or answer while it is open. Otherwise they are held
  above the reply bar, with **Add to reply** and **Discard**.
- A recording is never dropped by the app. Board:
  [docs/design/2026-12-26-reply-bar-voice](docs/design/2026-12-26-reply-bar-voice/README.md).
- The agent's draft (C15) is the composer prefilled: "Agent's draft · To <thread>".
- Every send says **Sent** on tap (see Sends). The Sent card takes the top of the content.

## Sends: at once, with undo

- **On tap** the card, the status, the composer and the drafts all change, before the server answers.
  The server holds the send for the Undo time plus one second, then gives it to the agent.
- **One snackbar** (`SendPill` on the web, `SendSnack` in the app, which draws it alone there): a
  tick inside a ring that empties once over the hold, "Sent 2 answers and a reply" (more than two
  kinds: "Sent 4 items"; away from the page: "Sent to <title>") and **Undo**. No number; reduced
  motion shows the seconds instead of the ring. It sits above the message box and follows from page
  to page. Z undoes on the web when not typing; Escape or a swipe puts it away and changes nothing
  about the send. Hovering does not stop the ring. A screen reader hears it once.
- **Undo** restores everything that was sent, ahead of anything typed since; away from the page it
  takes you back. Each send keeps its own time, and the snackbar shows the newest.
- **Closing never cancels.** A send the server never had is saved on the device and posted again.
- **Looked sent but was not:** once the ring is empty the card says "Not sent yet. No connection."
  with **Try now** and **Edit**; elsewhere the snackbar says "Not sent: <title>" for 6 s. A refusal
  brings everything back; an Undo that arrives too late says so.
- Cards in a chat take no replies, so they have no Undo.

## Notices: one snackbar

- **One rule.** Every transient notice uses the one snackbar (`src/ui/components/Snackbar.tsx`,
  queue in `src/ui/snackbar.ts`). Nothing else floats: no other toast, pill, banner or flash. It is
  a dark pill (`--overlay`) with a check, one line of text and at most one action button. It sits
  just above the bottom composer (at the bottom edge when there is none), follows the composer and
  the keyboard, and keeps clear of the safe area. It stays 6 s; hover or focus holds it and Escape
  dismisses it. It is a polite live region. One shows at a time; the rest queue in order.
- **Not notices, so they stay put.** Inline errors and their hints (a field, an upload, a nudge),
  persistent states (the Sent card, a finish summary card, the Nudge label, the dictation strip) and the
  bottom bar's own text. They never move to the snackbar.

## Snooze and Archive

- **Swipe** (touch and pen) a Home card left: two labelled buttons, Snooze (grey) and Archive (ink).
  Nothing happens until one is tapped. One card is open at a time.
- **⋯** takes the place of the time on hover or focus, and sits beside a page's title. It opens the
  one menu (a sheet on a phone): 3 hours, tomorrow, next week (Monday), until the agent replies, a picked time, Archive. On a
  focused card or a page, **S** opens it and **E** archives.
- **Away lists:** "Snoozed N · Archived N" under the cards leads to `#snoozed` and `#archived`.
- Every action offers **Undo** in the snackbar. An Undo notice replaces the one on screen and is not
  held by hover, so it ends with the server's own window.
- A card that came back says why until its page is opened. Cobalt stays for the agent; no red,
  because nothing is deleted.

## Cards

- **Ask:** serif question, options as rows with a radio, agent recommendation in ember, ink
  primary naming the choice; answered shows a filled circle and "You chose … · woke the agent".
- **Skip:** every open Ask has a quiet "Skip" link under its options. It drafts "Skipped" (with
  "Undo skip") and sends with the page's Send. A skip counts as
  handled and reads "Skipped" once sent.
- **Asks group:** one question at a time. A numbered step strip sits above it: a circle per question.
  A step is open (ring and number), drafted (grey fill and
  check), sent (white and check), or changed (cobalt dot); the state is also said in words. Back and
  Next sit in the foot. On the last question of a page, Next reads "Next open" while another is
  unanswered, then "To Send", which focuses the page's Send. Keys: arrows and J/K step, digits
  pick, the number after the last option opens the typed answer, Enter goes to the next open question.
  A pick never moves on by itself. A question that changes while it is on screen re-renders in place
  with a "Changed" mark.
- **Proposed steps:** check circle, title, "owner · when" meta; untick to leave a step out;
  approving starts the agent steps and turns "You" steps into ActionRequired items.
- **ActionRequired:** the same row anatomy on a white card; the state shows on the check circle;
  "Mark done" ink pill.
- **Finish summary:** on a page, a hero card at the top and the page's only status. A faint done-tone
  wash, a ring and a check drawn in once (ring, then check, then one faint halo; once per tab
  session for each finish, reduced motion shows it whole), serif "Finished.", the one-line summary
  (shown here, not under the title), and "22:59 · took 2 h 14 min" in muted caption. A finished
  page is read only and has no other status text: no status pill, Needs-you sliver, Activity change marks, "Mark all seen",
  Earlier-version link, Sent receipt, reply composer or gutter "+". The bottom bar holds only the
  next-thread prompt (or "All clear").
- **Sent:** the finish summary card's sibling, at the top of a page. Serif "Sent." with the wait in muted
  words ("With the agent for 12 min."), then what was sent, one line each, and "Delivered to the
  session". While held it reads the same, with "Sent at 10:45" below (Undo is in the snackbar). A send that could not
  be delivered shows an alert, "Not delivered", the items kept and "Try again". The card stays
  until the agent first writes after the send; then it is one receipt line. The cobalt stamp under
  "Sent." is drawn once in that page; reload shows the word plain. It is
  decoration, never a link. Reduced motion shows the stamp whole.
- **Nudge:** a quiet pill, `min-h-11`, hairline border (`border-strong`), no fill: "Idle 2 h · Nudge".
  It sits under the summary on a stale Home card and beside the status pill on a stale page, never
  in the bottom bar. After a tap it reads "Nudged 00:12" in muted text and is disabled until the
  server takes another (10 min). A failed nudge turns the border ember and reads "No agent listening ·
  Try again". A finished page has none.
- **Fold:** while a send waits, and on a Finished page, the blocks sit under the card, behind one
  rule and a "Show the page as you sent it · N blocks" pill (the Updates "Show N
  earlier" pill; "Show the page · N blocks" when Finished, with every block folded and the
  Earlier-version link inside). Collapsed, they are inert. A block that needs you (an open Ask or action) never folds. A failed
  send does not fold the page. A jump from the Needs-you sliver opens the fold. The agent's first write ends the fold.
  A closed fold paints nothing: no heading, gutter mark or change mark of the folded blocks shows
  over the pill or the time.

## Code, terminal and diff blocks

- **Icon tools** in the title bar, each with a name, a tooltip and a 44 px target on touch: wrap,
  copy, expand or collapse, and on a diff fold all. Copy shows a tick only when something was
  copied; otherwise it says "Copy failed".
- **Long lines.** Prose (md, txt) and shell wrap; other code scrolls, and a fade with an arrow on
  the right says there is more. The wrap button overrides either.
- **Shell** (`sh`, `bash`, `zsh`, `shell`, `console`) is a terminal: the one dark surface in the
  light product (`--terminal*`). A `$` marks each command, not continuations, comments or output,
  which is muted. Wrapped lines hang indented. Copy takes the commands only. The column left of a
  line still opens its comment.
- **Pictures** have a full-size button (and a click, with a mouse): over the page, press to zoom,
  Escape or the cross closes. A tap on a picture still picks it for a comment.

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
  checklists. A diagram wider than a phone is drawn a second time to fit it, without a frame;
  elsewhere, and when even that is too wide, it scrolls sideways instead of shrinking. On a phone no
  diagram has a frame. Flow, sequence and state diagrams use soft shapes: grey without outlines,
  muted lines, small open arrowheads, a decision as a flat hexagon, and no cobalt. An author's own
  colours win.

## Text size in the iOS app

- **iPad sets text larger; iPhone keeps the scale below.** Body text is 17pt on an iPad and 15pt on
  an iPhone. Every other font size and line height in the app scales by the same factor (17/15), so
  13pt becomes 15pt, 22pt 25pt and the 32pt title 36pt. The device decides, not the window width, so
  an iPad in a narrow split view is still an iPad.
- **One place sets it.** Every size is written as `pt(…)` in `apps/ios/src/ui/theme.ts`, which asks
  the device once. The factor and its rule live in `apps/ios/src/logic/type-scale.ts`.
