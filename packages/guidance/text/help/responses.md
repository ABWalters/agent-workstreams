---

name: responses
title: Reading responses
shown: help topic "responses"
---

## Rules

The user's answers, done ticks, comments and free replies are responses. Read them with `get_responses`:

- With no arguments it returns every response on every thread, oldest first.
- `thread` limits it to one thread. `since` takes the cursor from the last call, so you get only new responses.
- A comment on one piece of a block has an `anchor` such as `part:paragraph:2:Rollout` (the 2nd paragraph of the block, under the heading "Rollout") and that piece's opening words, or the selected text, as `quote`.
- Each response has `batch` (the send it came in), `kind` (`answer`, `done`, `message` (topic "messages"), `comment`, `leave` or `reply`), `block`, and for an answer `choice` (option ids) and `text`, or `skipped: true` when the user skipped the question (topic "asking").
- A reply, comment or answer can carry pictures the user attached (photos or screenshots, up to 4, shrunk to JPEG). They are listed as `images`: asset names in that thread. The text may be empty when only a picture came. Look at one with `get_asset` (`thread`, `asset`); it returns the image. The wake text names them too.
- A message that starts a thread can carry pictures as well. Its text lists the names; look at one with `get_asset` (`request`, `asset`) before you create the thread.
- A send is held for a few seconds so the user can undo it; its responses are not returned until the hold is over. Reading them records that you have them.

You hear of a send through the `answers` event (topic "listening"). The event carries ids only. The same event also carries nudges (topic "nudges").
