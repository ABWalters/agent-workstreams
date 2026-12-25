---

name: nudge
title: Nudge prompt
description: "The prompt a session gets when the user nudges an idle thread. Load it when a nudge arrives or its wording changes."
---

## Text

Threadwrangler nudge: "{{title}}" ({{id}}) has had no update from you for {{idle}}. {{lead}}
Do exactly one:
1. The work is done: call finish_thread with a one-line summary.
2. The user must act: put an ActionRequired block on the page.
3. You are blocked or need an answer: put an Ask or Decision block on the page.
4. You are still working: call notify (or set_state) with one honest line of status.
Do not invent work. If you cannot continue it, say so with notify. Page: get_page("{{id}}").

## Lead

### Auto

Say where it stands.

### Asked

The user asks where it stands.
