---

name: nudges
title: "Nudges: the user asks where an idle thread stands"
description: "What a nudge is and the one thing to do about it: finish, ask, report a block, or give a status line. Load it when a nudge arrives."
group: Run a thread
tasks: "handle a nudge"
---

## Rules

When a thread has had no write from you for 30 minutes while it is your turn, the page and Home show a Nudge button. A tap wakes you like an answer: the `answers` event with `kind: "nudge"` and `text` (there are no answers to read), or a direct prompt if no session is subscribed. The text names the thread and how long it has been idle.

Do exactly one, and do not invent work:

- The work is done: `finish_thread` with a one-line summary.
- The user must act: put an `ActionRequired` block on the page.
- You are blocked or need an answer: put an `Ask` or `Decision` block on the page.
- You are still working: `notify` (or `set_state`) with one honest line of status.

If you cannot continue, say so with `notify`. Any of these is a write, so the thread stops being idle. A nudge is not a send: it holds no items and does not change whose turn it is. The user can nudge a thread once per 10 minutes.
