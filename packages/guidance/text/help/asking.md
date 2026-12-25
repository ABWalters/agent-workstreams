---

name: asking
title: Asking the user
description: "Ask, Asks and ActionRequired blocks: how the user answers, what a skip means, how to read answers. Load it before you ask the user anything."
---

## Rules

An `Ask` is one question with options. The user picks one, may type a note, and sends. The answer reaches you as an `answers` event (topic "listening"); read it with `get_responses`.

- `Ask` takes `question=` and `Option` children, each with a unique `id`. Add `multi` to let the user pick several. Mark the default `recommended`.
- `Asks` groups related questions. Each inner `Ask` needs its own `id` (lowercase letters, digits and dashes). A group holds at least two.
- `ActionRequired label="…"` asks the user to do something and tick it done. The label is a short title; the body may be a list.
- Keep unrelated questions in separate blocks.
- An answer stays answered only while the question and its options are unchanged. Editing either reopens it.
- A group's answers carry the inner Ask's `question` id.
- A skipped question comes back with `skipped: true` and no choice or text. It counts as handled: ask again under a new block id if you need the answer, or go on and say what you assumed. No response means still unanswered.
- A clear answer becomes a `Decision` at your next page write.
- `set_state` `waiting` is refused while the page has no open question, action or message.

## Examples

### One question

```mdx
<Ask question="Which path should we take?">
  <Option id="small" recommended>Ship the small fix now</Option>
  <Option id="rewrite">Rewrite the module first</Option>
</Ask>
```
