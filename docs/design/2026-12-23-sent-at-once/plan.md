# Sent at once, with undo: build plan

| Part | Change |
| --- | --- |
| Core | The sender saves the batch, shows it as sent and clears the page's drafts before the hub replies. Snackbar and ring read a saved tray, so they survive a page change or reload. Undo works by the send's own id, even if the first post has no reply yet. |
| Start a workstream | The same saved outbox and its own send id. |
| Hub | Holds for the chosen time plus 1 second. A held send counts as the agent's turn. |
| Web and app | One snackbar with a ring. No countdown on the Sent card, the start card or the app's composer. Home says "Sent". Inside the app, only the app draws the snackbar. |
| DESIGN.md | A Sends section replaces the Sent card's countdown. |

Cards in a chat take no replies any more, so the chat-card undo on the board was not built.
