---

name: blocks
title: Blocks and MDX
description: "Every component a page block may use, one line each, and which topic explains it. Load it before you write a block with a component you have not used."
---

## Rules

A block is one piece of the page. Its id is lowercase letters, digits and dashes, and its MDX is at most 64 KB. Components:

- `Notification`: a short note. `Status state="active"` (or `waiting`, `blocked`, `finished`): a state label.
- `Steps` with `Step` children: a plan, one line each, with an optional `owner` and `when`. The user can trim it. A plan never counts as needing the user.
- `Decision`: a settled question. It stays on the page until your next page write (put, remove or move a block, or finish), then moves to the earlier versions. With `actedOn=` or `supersededBy=` it is archived at once. `Decisions` holds several `Decision` children.
- `Ask`, `Asks`, `ActionRequired`: topic "asking". `Message`: topic "messages". `WorkInProgress`: topic "work".
- `Image`, `Html`: topic "images". Fenced `mermaid`: topic "diagrams". Fenced code, `diff` and `<Diff file=>`: topic "code". Fenced `gherkin`: topic "requirements". Markdown: topic "markdown".

Not allowed: `import`, `export`, `{expressions}`, raw HTML beyond the tags in "markdown", and any component not listed here. A bare `<` or `{` in text is read as code: write `&lt;` or wrap it in backticks. A rejected block names its line and the rule it broke, and one bad block rejects the whole `put_blocks` call.

Changing a block's content marks its earlier comments outdated. Removing a block archives it, with its comments, under "Earlier version". Length limits: topic "limits".

## Examples

### A plan the user can trim

```mdx
<Steps>
  <Step owner="Agent" when="today">Swap the theme file to the new tokens</Step>
  <Step owner="Agent" when="Friday">Update the screenshots</Step>
</Steps>
```
