---

name: workflow
title: The workflow
description: "How to run a thread: when to start a new one, how to keep the page current, and when to finish. Load it before you start work on a thread."
---

## Rules

The full workflow is the `threads` skill (`skill://threads/SKILL.md`), or the MCP prompt of that name. To tidy threads, use `thread-cleanup`.

- Start a new thread when the request needs its own title, has a different "done", touches another product, repo or area, starts with "also", "separately" or "can we", or needs its own plan, PR or decision. Stay on the thread for the same goal. When you split, create the thread, answer there, and leave one line here linking it. Unsure? Split.
- The title names the goal. Rename it (`rename_thread`) when the work drifts from it. Finish it (`finish_thread`) when the goal is reached; that is refused while a `WorkInProgress` block is on the page.
- A message that starts "Please start a thread based on this message" carries a request id: pass it as `request` to `create_thread`.
- Never leave a question, decision, blocker, merge or deploy request, credential or action only in chat. Put it on a page first (an `Ask`, `Decision` or `ActionRequired`), then mention the page in chat.
- Keep the page current: replace an answered `Ask` with a one-line `Decision`, and update the status when a PR or review changes. Tool replies name answered pages you have not updated.
