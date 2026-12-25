---

name: asking
title: Asking the user
shown: help topic "asking"
---

## Rules

An `Ask` is one question with options. The user picks an option, may type a note, and sends it. The answer comes back to you as an `answers` event (topic "listening").

- `Ask` takes `question=` and `Option` children, each with a unique `id`. Add `multi` to let the user pick several. Mark the default with `recommended`.
- `Asks` groups questions the user should answer together. Each inner `Ask` needs its own `id` (lowercase letters, digits and dashes). A group holds at least two.
- `ActionRequired label="..."` asks the user to do something and tick it done. The label is a short title, not button text. The body may be a list.
- Keep unrelated questions in separate blocks.
- An answer stays answered only while the question and its options are unchanged. Edit the wording or an option and the question is open again.
- Read answers with `get_responses`. A group's answers carry the inner Ask's `question` id.
- The user may skip a question instead of answering it: the response has `skipped: true` and no choice or text. It counts as handled. Either ask again under a new block id, when you really need the answer, or proceed and say what you assumed. No response at all means still unanswered.
- Reading a clear answer turns the question into a `Decision`: a listed option, a skip (it reads "Skipped") or a done tick, with no typed text, picture, reply or open comment, and for `Asks` every question. That `Decision` leaves the page at your next page write.
- `set_state` `waiting` is refused while the page has no open question, action or message.

## Examples

### One question

```mdx
<Ask question="Which path should we take?">
  <Option id="small" recommended>Ship the small fix now</Option>
  <Option id="rewrite">Rewrite the module first</Option>
</Ask>
```

### Several related questions

```mdx
<Asks title="Release">
  <Ask id="scope" question="What ships in v1?">
    <Option id="core">Core only</Option>
    <Option id="all">Everything</Option>
  </Ask>
  <Ask id="date" question="When?">
    <Option id="week">This week</Option>
    <Option id="month">Next month</Option>
  </Ask>
</Asks>
```

### A task for the user

```mdx
<ActionRequired label="Rotate the staging key">
- Open the vault item for staging
- Generate a new key and store it
</ActionRequired>
```
