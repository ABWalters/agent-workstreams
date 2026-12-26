---
name: start
title: Start here
description: "How to run a thread and write a page: when to open one, keeping it current, block rules and every component. Load it before your first write on a thread."
group: Run a thread
tasks: "start or split a thread, keep a page current, list components"
---

## Rules

The full workflow is the `threads` skill (`skill://threads/SKILL.md`), or the MCP prompt of that name. To tidy threads, use `thread-cleanup`.

- Start a new thread when the request needs its own title, has a different "done", touches another product, repo or area, starts with "also", "separately" or "can we", or needs its own plan, PR or decision. Stay on the thread for the same goal. When you split, create the thread, answer there, and leave one line here linking it. Unsure? Split.
- The title names the goal. Rename it (`rename_thread`) when the work drifts from it. Finish it (`finish_thread`) when the goal is reached; that is refused while a `WorkInProgress` block is on the page.
- A message that starts "Please start a thread based on this message" carries a request id: pass it as `request` to `create_thread`.
- Never leave a question, decision, blocker, merge or deploy request, credential or action only in chat. Put it on a page first (an `Ask`, `Decision` or `ActionRequired`), then mention the page in chat.
- Keep the page current: replace an answered `Ask` with a one-line `Decision`, and update the status when a PR or review changes. Tool replies name answered pages you have not updated.

### Blocks

A block is one piece of the page. Its id is lowercase letters, digits and dashes, and its MDX is at most 64 KB. Every component and fence, with the topic that explains it:

- `Ask`, `Asks` (with `Option`), `ActionRequired`, `Decision`, `Decisions`: topic "asking".
- `WorkInProgress`, `Steps` (with `Step`), `Notification`: topic "work".
- `Message` (a `text` fence inside): topic "messages".
- `Image`, `Html`: topic "images". `mermaid` fence: topic "diagrams". `svg` fence: topic "svg".
- Show pictures on the page with `Image`; do not link to them. A link is only for a whole board or page.
- `code` fences, `diff` fence, `<Diff file=>`: topic "code". `gherkin` fence: topic "requirements". Prose: topic "markdown".

Not allowed: `import`, `export`, `{expressions}`, raw HTML beyond the tags in "markdown", and any component not listed here. A bare `<` or `{` in text is read as code: write `&lt;` or wrap it in backticks. A rejected block names its line and the rule it broke, and one bad block rejects the whole `put_blocks` call.

Changing a block's content marks its earlier comments outdated. Removing a block archives it, with its comments, under "Earlier version". Length limits: topic "limits".

## Examples

### A starter page

One block: the context, then the question.

```mdx
The import takes 9 minutes. Most of it is one slow query.

<Ask question="Fix the query now?">
  <Option id="now" recommended>Fix it in this change</Option>
  <Option id="later">Ship first, fix later</Option>
</Ask>
```
