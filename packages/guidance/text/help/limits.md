---

name: limits
title: Length limits
description: "Every length limit on blocks, titles, notes and pages, and what a length error says. Load it when a write is rejected or warns about length."
group: Run a thread
tasks: "fix a length error"
---

## Rules

Each part has a limit. A limit is checked when you write: a value over it rejects the call and says how far over. Stored content is not changed, so an older long block still reads.

- A question (`Ask question=`, `Asks title=`): one line, {{limit.question}} characters.
- An `Option`'s text: one line, {{limit.optionLabel}} characters.
- A `Decision`: `question=` {{limit.decisionQuestion}} characters; its answer, one line, {{limit.decisionAnswer}} characters; `reason=` {{limit.decisionReason}} characters (optional).
- A `Notification` or `notify` note: {{limit.notification}} characters.
- A goal: {{limit.goal}} characters. A thread holds {{limit.milestones}} milestones of {{limit.milestone}} characters each.
- A thread title: one line, {{limit.title}} characters. A summary (`create_thread`, `set_state`, `finish_thread`): one line, {{limit.summary}} characters.
- `ActionRequired`: `label=` {{limit.actionLabel}} characters; its instructions {{limit.actionBody}} characters and at most {{limit.actionItems}} list items.
- A `Step`'s text: {{limit.step}} characters. An `Image`'s `alt=`: {{limit.alt}} characters.
- A Markdown block has no hard limit. Over {{limit.markdownChars}} characters or {{limit.markdownLines}} lines of prose, the call still saves and returns a warning. Code, diagrams, table rows and `<details>` bodies do not count.
- A page: a soft limit of {{limit.pageBlocks}} live blocks and {{limit.pageChars}} characters of prose. Code, diagrams, tables, `<details>` bodies and `Html` previews do not count. A write over either is saved with a warning: remove stale blocks, or move a new topic into its own thread.

A revision is a write that changes, adds or removes blocks. Write results name the blocks unchanged for {{limit.revisions}} or more revisions (never one with an open question or action). Check each: update it, remove it, or leave it if still relevant.

## Examples

### A one-line question and a one-line decision

```mdx
<Ask question="Ship the small fix now?">
  <Option id="yes" recommended>Yes, ship it</Option>
  <Option id="no">Not yet</Option>
</Ask>

<Decision question="Ship the small fix now?" by="you" at="2026-12-21T14:52" actedOn="https://example.com/commit/abc123">Yes, ship it.</Decision>
```
