---

name: markdown
title: Markdown and writing for the reader
description: "What is particular to our Markdown: links, callouts, folds, the allowed HTML, pictures, and the context rule for writing. Load it before you write prose in a block."
group: Write the page
tasks: "write prose, links, callouts, folds"
---

## Rules

Write standard GitHub-flavoured Markdown. These are the differences:

- **Links:** `[text](https://…)`. Never a bare file name, "see X" or PR number without its link. Web links open in a new tab; `#anchors` (every heading has one) and `/thread/…` links stay in the page. `javascript:` and `data:` links are dropped.
- **Callouts:** `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` on the first line of a blockquote.
- **Folds:** `<details><summary>Title</summary>`, a blank line, the Markdown, a blank line, `</details>`. Add `open` to start open. The summary is one line and may not hold an `Ask`, `Asks`, `ActionRequired` or `Steps`.
- **HTML:** only `<details>`, `<br />`, `<kbd>`, `<sub>` and `<sup>`. Any other tag or attribute is rejected.
- **Pictures and diagrams:** `![alt](name.png)` shows an uploaded asset (topic "images"); remote pictures are refused. A `mermaid` fence is a diagram (topic "diagrams").
- **Not allowed:** `<!-- comments -->`, `<https://autolinks>` (write the bare URL), and an unescaped `{` or `<`.
- **The context rule.** Write enough to decide with no other context. Lead with the answer in a sentence or two, then the situation with a real example, the options and what each costs, and a picture where it helps. Give evidence as a link with its point stated. Cut repetition, process narration and hedging. Put long detail in a fold. Keep to the limits (topic "limits").

## Examples

### A question with its context and a fold

```mdx
> [!IMPORTANT]
> **Which database for the queue?** Redis is quick but loses jobs on restart. See [the load test](https://example.com/load-test).

<details>
<summary>Numbers behind the options</summary>

Redis: 12,000 jobs a second. Postgres: 900, and no job is lost.

</details>
```
