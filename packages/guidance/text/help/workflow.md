---

name: workflow
title: The workflow
shown: help topic "workflow"
---

## Rules

The workflow is the `threads` skill: when to open a thread, how to ask, how to read answers and keep the page current. It is the skill `threads` (`skill://threads/SKILL.md`) or the MCP prompt of that name. To tidy threads, use `thread-cleanup`.

A message that starts "Please start a thread based on this message" carries a request id: pass it as `request` to `create_thread`, so the user's Home shows the new thread as the answer.

Syntax in one line: `list_threads`, `create_thread`, `put_block` or `put_blocks`, an `Ask` to ask, `get_responses` then `resolve_comments` to answer back, `finish_thread` at the end.

Start a new thread when any is true:

- the request needs its own title to make sense;
- it has a different "done" (it can finish while this thread stays open, or the reverse);
- it touches another product, repo or area;
- it starts with "also", "separately", "while we are at it" or "can we";
- you are about to add a new top-level heading;
- it needs its own design, plan, pull request or decision.

Stay on the thread for a question about, change to, or next step of the same goal. When you split: create the thread, answer there, leave one line here linking it. Unsure? Split.

The title names the goal. When the goal is reached, call `finish_thread`. If a write's reply says the thread has changed a lot since it was titled, rename it (`rename_thread`) if it still names the goal, or start a new thread.

Never leave a question, decision, proposal, blocker, merge or deploy request, credential or action request, or next step only in chat. Write it on a thread page first (an `Ask`, `Decision` or `ActionRequired` block, on an existing page or a new one), then mention the page in chat. A missing "Needs you" item is a bug.

Keep the page current: replace an answered question with a one-line `Decision`, update the status when PRs or reviews change (tool replies name answered pages you have not updated), and call `finish_thread` when the work is done. Before you end a turn that asks the user for something, check that it is on a page. When you create a PR or ask to merge, put the PR list and the merge question on a thread.

## Examples

### A merge question on a page

```mdx
<Ask question="Merge PR #15 now?">
  <Option id="yes" recommended>Yes, merge</Option>
  <Option id="no">Not yet</Option>
</Ask>
```
