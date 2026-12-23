# Side panel for one session

Workstreams beside the chat that started them, in the host app's side panel.

- **Options:** A, a list that opens into the page; B, write first; C, one page with a switcher.
- **Chosen:** A, with one change: it is Home filtered to the session, keeping Home's pills (You,
  Agent, Idle, Snoozed). The board's group headings, Finished fold and "need you in other sessions"
  line were dropped. Dark mode follows the system.
- **Contents:** [the board](board.html) (live, invented data) and `shots/` (the built panel).

![List at 360 px, light](shots/list-360-light.webp) ![Page at 360 px, dark](shots/page-360-dark.webp)

## Microphone

Checked in headless Chromium: inside a cross-origin iframe, the microphone is refused unless the
host sets `allow="microphone"` on the iframe. It also needs https or localhost. An embedded browser
view that is not an iframe depends on the host app granting the permission.

OpenCode's desktop app, read from its source and not tried, grants its window only clipboard-write
and notifications
([windows.ts](https://github.com/anomalyco/opencode/blob/dev/packages/desktop/src/main/windows.ts)),
so dictation is likely refused there. Typing works.
