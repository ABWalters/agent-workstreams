---

name: markdown
title: GitHub-flavoured Markdown and writing for the reader
shown: help topic "markdown"
---

## Rules

Write every Markdown block as GitHub-flavoured Markdown. The page renders all of this:

- Tables (with `:--` / `--:` alignment), task lists `- [x]`, `~~strikethrough~~`, bare links, footnotes `[^1]`, blockquotes, nested lists, hard breaks (a trailing backslash), `---`, fenced code (topic "code") and headings. Each heading gets an anchor: `[see below](#the-heading)` works.
- **Links:** always standard syntax, `[text](https://…)`. Never write "see X", a bare file name or a PR number without a link to it. Web links open in a new tab; `#anchors` and `/thread/…` thread links stay in the page. `javascript:` and `data:` links are dropped.
- **Callouts:** `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]` on the first line of a blockquote. Use one for the context of a decision, or for a risk.
- **Long optional detail:** `<details><summary>Title</summary>`, a blank line, Markdown, a blank line, `</details>`. Add `open` to start open. Put the summary on its own line. It may not hold an `Ask`, `Asks`, `ActionRequired` or `Steps`. The only other HTML tags are `<br />`, `<kbd>`, `<sub>` and `<sup>`; any other tag or attribute is rejected.
- **Diagrams:** a fenced `mermaid` block (topic "diagrams") for flow, sequence and state, or a fenced `svg` block (topic "svg") for a drawing. Remote images are refused; `![alt](name.png)` shows an asset you uploaded with `put_asset` (topic "images").
- Not Markdown here: `<!-- comments -->`, `<https://autolinks>` in angle brackets (write the bare URL), and unescaped `{` or `<`.

**The context rule.** Write enough to decide with no other context. Lead with the answer in a sentence or two, then show: the situation (what happens now, with a real example); the options (what each looks like and costs); a picture where it helps (diagram for flow/order, table to compare, code or sample output for anything typed or seen); evidence as a link with its point stated. Cut repetition, process narration and hedging, not context or examples. Put long detail in a fold. Keep one goal per thread; a single topic may be long. The `Ask` question stays one line: put its context in a short paragraph or an alert in the block above it, and the extra detail in a `<details>`. Keep to the length limits (topic "limits").

## Examples

### A question with its context

````mdx
> [!IMPORTANT]
> **Which database for the queue?** The worker needs a durable queue before the Friday launch. Redis is quick to add but loses jobs on restart; Postgres is slower but we already run it. See [the load test](https://example.com/load-test) and [PR 41](https://example.com/pull/41).

<details>
<summary>Numbers behind the options</summary>

| Option | Jobs per second | Loses jobs on restart |
|:--|--:|:--|
| Redis | 12,000 | Yes |
| Postgres | 900 | No |

```mermaid
flowchart LR
  A[Web] --> B{Queue}
  B --> C[Worker]
```

</details>

<Ask question="Use Postgres for the queue?">
  <Option id="postgres" recommended>Yes, Postgres</Option>
  <Option id="redis">No, add Redis</Option>
</Ask>
````

### Every construct

```mdx
# Release notes

Plain text with **bold**, _italic_, ~~struck~~, `code` and a [link](https://example.com).[^1]

- [x] Tests pass
- [ ] Docs updated
  - [ ] Screenshots

> [!TIP]
> Run `mise run ci` before you push.

> [!WARNING]
> The migration cannot be undone.

| Step | Owner |
|:--|--:|
| Build | agent |

[^1]: A footnote, linked from the text above.
```
