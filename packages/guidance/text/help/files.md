---

name: files
title: Attached files
shown: help topic "files"
---

## Rules

Local server only. `attach_file` puts a file of your repo on a thread: `path` relative to the repo root (absolute for a file in another worktree of the same repo), `kind` `plan`, `decision`, `finding` or `other`. The user reads it full screen and comments on Markdown.

- Write the path in a block to place it: on a line of its own (or a list of paths) it shows as a file row, inside a sentence as a link. A file you never mention is listed under "Other files". A path that is not attached is plain text.
- A file from a worktree that is later removed is read from the same path in the main checkout.
- The server reads the file again when the page is opened, so edits need no new call. Attaching again changes the kind.
- Refused: paths outside the repo, dotfiles, ignored files, files that may hold secrets, other types than Markdown, text, code, pictures and PDF, and files over 1 MB.
- A comment on a file arrives in `get_responses` with `file` and `lines` in place of `block`. Answer with `reply_to_comment`, then `resolve_comments` with `file`.

## Examples

### A plan in a row of its own

```mdx
The order of work is in the plan:

docs/plans/offline-packs.md
```
