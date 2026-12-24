# Threadwrangler design (v2 proposal)

Proposed replacement for `../DESIGN.md`. One visual language for the viewer and the chat cards.
Mocks: `mockups.html` (screens) and `board.html` (components C1–C17, Updates variants U0–U4).
Tokens: `tokens.css`, ready to become `src/ui/theme.css`.

## Rules kept from v1

- **Tokens are the only colours.** shadcn/ui names stay (`--background`, `--card`, `--primary`,
  `--muted`, `--border`, `--destructive`) plus the `--state-*` colours. No arbitrary values;
  `bun run lint:design` still enforces it.
- **Colour is never the only cue.** Every state pill has a dot and a word.
- **Cards are the viewer's components.** Ask, ActionRequired, Notification and Finished look the
  same in chat and on the page; chat cards have no comment layer.
- **Restricted MDX only**, listed in `src/mdx/mdx.ts`.

## New in v2

- **Warm paper, light only.** Off-white `--background`, near-white `--card`, warm grey ink. The
  `.dark` block stays unused.
- **Serif carries meaning, sans runs the UI.** Newsreader for the brief headline, page title,
  block headings, the "Today" heading and questions (`--text-display`, `-title`, `-heading`,
  `-lede`). Hanken Grotesk for body, rows and controls. Body text is never serif.
- **Headline with a muted second half.** "3 need you. *5 moving.*"; "Finished. *Smoke done in 6
  minutes.*" The first half is the fact, the second the context.
- **Pills for controls.** `--radius-pill` buttons. Primary is ink (`--primary`) and commits a
  decision; its label names the outcome ("Start 2 steps · 1 for you"), never "OK" or "Submit".
  Secondary is outlined (`--border-strong`).
- **Ember is the agent's colour, and only the agent's.** `--agent` marks things that pass between
  you and the agent: the node mark, the needs-you pill, the agent's draft, and the Send that wakes
  the session. `--state-waiting` is an alias. Do not use it for decoration or errors.
- **Our mark.** A small node graph (one hub, three spokes), inline SVG, `currentColor`.
- **Tones for time-based items.** `--tone-{neutral,attention,done}` plus `-bar`: neutral =
  progress, attention = needs you or blocked, done = shipped or finished. Change notes ("was X,
  now Y") go in the meta line, not the text.
- **Updates feed = U1 rail.** "Today" serif heading plus muted date, time column, a line with
  dots coloured by tone, your own actions as a ring. Latest 3, then "Show N earlier". Home rows,
  chat cards and phone use U4 (one latest line).
- **Workstream rows.** Inbox anatomy: state tile, title + needs-you pill, summary, latest note,
  time. Home groups them Needs you → Moving → Finished this week.

## Commenting (GitHub's placement and flow)

1. Hover a block: a "+" appears in the left gutter.
2. Click the "+" or select text: a comment box opens under the block (selection quoted).
3. **Add comment** holds it as pending (dashed, "Pending" pill, editable); **Send now** sends it
   alone.
4. Pending comments ride in the reply composer: a "N pending" chip and one ember Send ("Send 2
   comments", or "Send reply + 2 comments" once you type). One Send is one wake.
5. Sent comments become an inline thread under the block; the agent replies in place. The foot
   says "Delivered · session woken" or "Saved · the session could not be woken".

## Composer and feedback

- A floating pill at the bottom of every workstream page: "+" attach, input, dictate, send. It
  grows into a card with a toolbar on focus, and lists pending comments when expanded.
- The agent's draft (C15) is the composer prefilled: "Agent's draft · To <workstream>".
- After any send, a dark toast (`--overlay`) at the bottom centre: "✓ Sent to the agent · Undo",
  about 5 s. Undo holds the wake for that time.

## Cards

- **Ask:** serif question, options as rows with a radio, agent recommendation in ember, ink
  primary naming the choice; answered shows a filled circle and "You chose … · woke the agent".
- **Proposed steps:** check circle, title, "owner · when" meta; untick to leave a step out;
  approving starts the agent steps and turns "You" steps into ActionRequired items.
- **ActionRequired:** the same row anatomy on an attention tint; "Mark done" ink pill.
- **Finished:** done-tone card with a "Finished." headline instead of a bare badge.
