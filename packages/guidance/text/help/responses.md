---

name: responses
title: Reading responses
description: "The get_responses tool: response kinds, comment anchors, pictures, and when a send arrives. Load it before you read the user's answers, comments or messages."
group: Ask and hear back
tasks: "read answers and comments"
---

## Rules

- With no arguments, `get_responses` returns every response on every thread, oldest first. `thread` limits it to one thread; `since` takes the cursor from the last call, so you get only new responses.
- A comment on one part of a block has an `anchor` such as `part:paragraph:2:Rollout` (the 2nd paragraph, under "Rollout") and a `quote` with the opening words or the selected text.
- Each response has `batch`, `kind` (`answer`, `done`, `message` (topic "messages"), `comment`, `leave` or `reply`) and `block`. An answer has `choice` (option ids) and `text`, or `skipped: true` (topic "asking").
- A reply, comment or answer can carry up to 4 pictures, listed as `images` (asset names in that thread). The text may be empty when only a picture came. Look at one with `get_asset` (`thread`, `asset`). A message that starts a thread may carry pictures too: use `get_asset` with `request` and `asset` before you create the thread.
- A send is held a few seconds so the user can undo it; its responses appear after the hold. Reading them records that you have them.
- The `answers` event (topic "listening") tells you a batch is ready. Nudges: topic "nudges".
