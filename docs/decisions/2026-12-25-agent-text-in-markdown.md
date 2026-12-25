# Agent-facing text lives in Markdown files

2026-12-25

## Decision

- Every word an agent reads from Threadwrangler lives in one Markdown file under
  `packages/guidance/text/`: server instructions, help topics, tool descriptions and their
  parameters, the listen steps, and the hub's prompts and reminders.
- Each file has YAML frontmatter (`name`, `title`, `description`, optional `max_chars`) and `##` /
  `###` sections. The help tool lists its topics from the `description` of each help file. Code
  picks a section and fills its `{{placeholders}}`. A placeholder with no value fails, and so does
  a section over `max_chars`.
- Files are imported as text (`with { type: "text" }`), not read from disk. The same code then
  runs under Bun, in the Worker bundle and in a bundled package.
- Skills stay in `skills/` as `SKILL.md` files, because they ship as skill folders.

## Why

- Reviewers read one Markdown file per topic instead of hunting for strings in code.
- The text stays in one place, so the hub's rules and the MCP surface cannot drift apart.

## Alternatives

- Keep the strings in TypeScript: hard to review, and the examples are copied by hand.
- Read the files at run time: the Worker has no file system, and a bundle would need the files
  beside it.
- Generate TypeScript from the Markdown: one more build step to keep in sync.

## Trade-off

- Imports with `type: "text"` depend on Bun, Wrangler and the bundlers agreeing on that syntax;
  `apps/cloudflare` builds and tests run in workerd to check it.
- Biome leaves `packages/guidance/text/` alone, so its wording is not reflowed by a formatter.
