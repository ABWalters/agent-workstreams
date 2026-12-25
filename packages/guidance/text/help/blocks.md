---

name: blocks
title: Blocks and MDX
shown: help topic "blocks"
---

## Rules

A block is one piece of the page. Its id is lowercase letters, digits and dashes, and it is at most 64 KB. Its MDX may use:

- GitHub-flavoured Markdown: headings, lists, task lists, tables, links, footnotes, alerts, `<details>`, code and diagrams. Call help with topic "markdown" for the syntax and the writing rules.
- Fenced `gherkin`: how a product behaves, as rules and scenarios; see the "requirements" topic.
- `Notification`: a short note inside the block.
- `Status state="active"` (or `waiting`, `blocked`, `finished`): a state label.
- `WorkInProgress`: what you are doing now; see the "work" topic.
- `Steps` with `Step` children: a plan, one line per step, each with an optional `owner` and `when`. The user can leave a step out. A plan never counts as needing the user.
- `Decision`: a settled question. It stays on the page only until your next page write (putting, removing or moving a block, or finishing), then moves to the earlier versions; sending it again does not bring it back. `set_state`, `notify` and comments do not count. With `actedOn=` or `supersededBy=` it is archived at once.
- `Decisions`: a compact list whose children are `Decision` elements.
- `Ask`, `Asks`, `ActionRequired`: see the "asking" topic. `Message`: see "messages".
- `Image`, `Html`: see the "images" topic. Fenced `mermaid` code: see "diagrams". Fenced code and `diff`, and `<Diff file=>`: see "code".

Not allowed: `import`, `export`, `{expressions}`, raw HTML other than the tags in "markdown", and any component not listed here. A bare `<` or `{` in text is read as code: write `&lt;` or wrap it in backticks. A rejected block names its line and the rule it broke. Fix it and send the call again; a bad block rejects the whole `put_blocks` call.

Changing a block's content marks its earlier comments outdated. Removing a block archives it with its comments under "Earlier version". Length limits: call help with topic "limits".

## Examples

### A plan the user can trim

```mdx
<Steps>
  <Step owner="Agent" when="today">Swap the theme file to the new tokens</Step>
  <Step owner="Agent" when="Friday">Update the screenshots</Step>
</Steps>
```

### A settled decision, archived once acted on

```mdx
<Decision question="Which palette?" by="you" at="2026-12-21T14:52" reason="Matches the brand" actedOn="https://example.com/commit/abc123">The warm palette.</Decision>
```

### A note and a state

```mdx
<Status state="waiting" />

<Notification>Tests pass on the branch. Waiting for a decision on the copy.</Notification>
```
