---

name: limits
title: Length limits
shown: help topic "limits", and the target of a length error
---

## Rules

Each part has a limit. The limits are checked when you write; a value over its limit rejects the call and says how far over it is. Stored content is not changed, so an older long block still reads.

- A question (`Ask question=`, `Asks title=`): one line, {{limit.question}} characters.
- An `Option`'s text: one line, {{limit.optionLabel}} characters.
- A `Decision`: `question=` {{limit.decisionQuestion}} characters; its answer, one line, {{limit.decisionAnswer}} characters; `reason=` {{limit.decisionReason}} characters (optional; leave it out when the answer says enough).
- A `Notification` or `notify` note: {{limit.notification}} characters.
- A thread title: one line, {{limit.title}} characters. A thread summary (`create_thread`, `set_state`, `finish_thread`): one line, {{limit.summary}} characters.
- `ActionRequired`: `label=` {{limit.actionLabel}} characters; its instructions {{limit.actionBody}} characters and at most {{limit.actionItems}} list items.
- A `Step`'s text: {{limit.step}} characters.
- An `Image`'s `alt=`: {{limit.alt}} characters.
- A Markdown block: no hard limit. Over {{limit.markdownChars}} characters or {{limit.markdownLines}} lines of prose, the call still saves the block and returns a warning. Fenced code, diagrams, table rows and `<details>` bodies do not count. Split the prose, or put the detail in `<details>` or the repo.

- A page: a soft limit of {{limit.pageBlocks}} live blocks and {{limit.pageChars}} characters of prose in total. Code, diagrams, tables, `<details>` bodies and `Html` previews do not count. A write that leaves the page over either is still saved, with a warning: check that the page is all up to date and on one topic. Remove stale blocks, or move a new topic into its own thread.

A limit error names the limit, the actual size and what to change. Fix it and send the call again.

A revision is a write that changes, adds or removes blocks. Write results name the blocks unchanged for {{limit.revisions}} or more revisions (never one with an open question or action). Check each: update it, remove it, or leave it if it is still relevant.

## Examples

### A one-line question and a one-line decision

```mdx
<Ask question="Ship the small fix now?">
  <Option id="yes" recommended>Yes, ship it</Option>
  <Option id="no">Not yet</Option>
</Ask>

<Decision question="Ship the small fix now?" by="you" at="2026-12-21T14:52" actedOn="https://example.com/commit/abc123">Yes, ship it.</Decision>
```
