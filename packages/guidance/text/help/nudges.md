---

name: nudges
title: "Nudges: the user asks where an idle thread stands"
shown: help topic "nudges"
---

## Rules

When a thread has had no write from you for 30 minutes while it is your turn (active, "with agent", or a send with no reply), the page and Home show a Nudge button. A tap wakes you the way answers do: the `answers` event with `kind: "nudge"` and `text` (`count` is 0, there are no answers to read), or, with no subscriber, a direct prompt to the holding or owning session. The text names the thread and how long it has been idle.

Do exactly one, and do not invent work:

- The work is done: `finish_thread` with a one-line summary.
- The user must act: put an `ActionRequired` block on the page.
- You are blocked or need an answer: put an `Ask` or `Decision` block on the page.
- You are still working: `notify` (or `set_state`) with one honest line of status.

If you cannot continue the work, say so with `notify`. Any of these is a write, so the thread stops being idle. A nudge is not a send: it holds no items and does not change whose turn it is. The user can nudge one thread once per 10 minutes. If nobody can be woken, the page says so and the user may tap again.
