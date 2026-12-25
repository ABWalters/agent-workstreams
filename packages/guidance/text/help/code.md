---

name: code
title: Code and diffs
description: "Code fences, diffs and the Diff file block: their options, comment anchors and size limits. Load it before you show a diff or a large code block."
group: Write the page
tasks: "show code or a diff for review"
covers: [Diff, diff, code]
---

## Rules

The user can comment on one line of a code block. The comment reaches you with an `anchor` such as `code:1:34` (the 1st fence, line 34) and the line's text as `quote`.

- Options go after the language: `title="src/a.ts"`, `start=10` (the first line number), `hl=12,14-15` (lines to mark, numbered from `start`). Colours exist for js, ts, json, html, css, sh, py, java and yaml; other languages are plain text. Over 400 lines the block folds to 20 with "Show all".
- `sh`, `bash`, `zsh` and `shell` show a terminal with a prompt per command. For a session with output, use `console` and start each command with `$ `. Copy takes the commands only.
- A `diff` fence holds a unified diff of any number of files. Options: `title=` and `fold="dist/ vendor/"` (path prefixes that start folded). Lock files, files over 400 rows and files with no open comment start folded. A diff that does not parse, or whose hunk counts do not match its header, is rejected with its line.
- Diff anchors are `diff:<n>:<path>:<line>`; `-<line>` is a removed line, numbered by the old file.
- A block is capped at 64 KB. For a bigger diff, save it to a file and use `<Diff file="…" />`: an absolute path under your home or temp folder, at most 1 MB, `.diff` or `.patch`. It takes the same `title=` and `fold=`.
- Anchors are numbered by position, so editing other text keeps them. Editing a block still marks its earlier comments outdated.

## Examples

### A big diff from a file

```mdx
<Diff file="/abs/path/to/changes.diff" title="PR 12" fold="dist/" />
```
