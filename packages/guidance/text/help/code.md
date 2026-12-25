---

name: code
title: Code and diffs
shown: help topic "code"
---

## Rules

A fenced block of code is shown with line numbers and syntax colours. The user can comment on one line: the comment reaches you with an `anchor` such as `code:1:34` (the 1st fence, line 34) and the line text as `quote`.

- Options go after the language: `title="src/a.ts"`, `start=10` (the first line number), `hl=12,14-15` (lines to mark, as numbered by `start`). An unknown language is plain text. Colours exist for js, ts, json, html, css, sh, py, java and yaml. Over 400 lines the block folds to 20 with "Show all".
- `sh`, `bash`, `zsh` and `shell` show as a terminal with a prompt per command. For a session with its output use `console` and start each command with `$ `. Copy takes the commands only.
- A fenced `diff` block holds a unified diff of any number of files (`git diff`, `gh pr diff`, `diff -u`). Options: `title=` and `fold="dist/ vendor/"` (path prefixes that start folded). Lock files, files over 400 rows and files with no open comment start folded. A diff that does not parse, or whose hunk counts do not match its header, is rejected with its line.
- Diff anchors are `diff:<n>:<path>:<line>` (`-<line>` is a removed line, the old number).
- A block is capped at 64 KB. For a bigger diff, save it as a file and use `<Diff file="/abs/path/changes.diff" />` (an absolute path under your home or temp folder, at most 1 MB, `.diff` or `.patch`; it takes the same `title=` and `fold=`). The server checks that it parses.
- Anchors are numbered by position, so editing other text keeps them. Editing the block still marks its earlier comments outdated.

## Examples

### Code with a title and a marked line

````mdx
```ts title="src/a.ts" start=10 hl=12
export function add(a: number, b: number) {
  const sum = a + b
  return sum
}
```
````

### A diff

````mdx
```diff title="Fix the total"
diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@
 const a = 1
-const b = 2
+const b = 3
 export { a, b }
```
````

### A big diff from a file

```mdx
<Diff file="/abs/path/to/changes.diff" title="PR 12" fold="dist/" />
```
