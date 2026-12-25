# Agent-facing text

Every word an agent reads from Threadwrangler is one of these Markdown files. The loader is in
`packages/guidance/src`; the decision is in [docs/decisions](../../../docs/decisions/2026-12-25-agent-text-in-markdown.md).

## Format

Frontmatter: `name` (the file name), `title`, `shown` (when the agent sees it), and optional
`max_chars`. Then `##` sections and `###` items. Code asks for a section by its heading and fills
`{{placeholders}}`; a missing value or an over-long section fails the tests.

To add a file: write it here, then add an import and an entry in `packages/guidance/src/files.ts`.
The tests fail if a file is missing from that list, or if one is listed but not on disk.

## instructions/

What the MCP server tells every agent when it connects.

- [`panel`](instructions/panel.md): Side panel hint. Appended to the server instructions when the hub has a side panel.
- [`server`](instructions/server.md): Server instructions. Sent to the agent when it connects to the MCP server.

## hints/

Text the hub writes for an agent: routing, nudges, reminders, prompts.

- [`answers-event`](hints/answers-event.md): The answers event. The schema of the answers event that tells an agent a batch is ready.
- [`archived`](hints/archived.md): Archived by the user. To the session that worked on a thread the user archived.
- [`listen-steps`](hints/listen-steps.md): How to subscribe to answers. In the listening help topic, and in the create_thread result.
- [`nudge`](hints/nudge.md): Nudge prompt. The prompt a session gets when the user nudges an idle thread.
- [`outdated`](hints/outdated.md): Unchanged blocks. After a page write, naming blocks that have not changed for a while.
- [`peek`](hints/peek.md): Peek. Inside the get_page and get_responses descriptions.
- [`routing`](hints/routing.md): Where an answer goes. Inside the server instructions and the tool descriptions that read responses.
- [`title`](hints/title.md): Title check. After a page write, once a thread has changed a lot since it was titled.
- [`upkeep`](hints/upkeep.md): Upkeep reminder. On a tool reply, for pages with answers the session has not followed up.
- [`wake`](hints/wake.md): Wake prompt for a batch of answers. The prompt that wakes a session with the user's responses.

## help/

The help tool topics: rules, then copyable MDX examples.

- [`asking`](help/asking.md): Asking the user. Help topic "asking".
- [`blocks`](help/blocks.md): Blocks and MDX. Help topic "blocks".
- [`code`](help/code.md): Code and diffs. Help topic "code".
- [`diagrams`](help/diagrams.md): Diagrams. Help topic "diagrams".
- [`files`](help/files.md): Attached files. Help topic "files".
- [`images`](help/images.md): Images and live previews. Help topic "images".
- [`limits`](help/limits.md): Length limits. Help topic "limits", and the target of a length error.
- [`listening`](help/listening.md): Hearing the user's answers. Help topic "listening".
- [`markdown`](help/markdown.md): GitHub-flavoured Markdown and writing for the reader. Help topic "markdown".
- [`messages`](help/messages.md): Messages to approve. Help topic "messages".
- [`nudges`](help/nudges.md): Nudges: the user asks where an idle thread stands. Help topic "nudges".
- [`requirements`](help/requirements.md): Requirements: how a product behaves. Help topic "requirements".
- [`responses`](help/responses.md): Reading responses. Help topic "responses".
- [`svg`](help/svg.md): SVG pictures. Help topic "svg".
- [`work`](help/work.md): Work in progress. Help topic "work".
- [`workflow`](help/workflow.md): The workflow. Help topic "workflow".

## tools/

One file per MCP tool: its description and parameter descriptions.

- [`archive_thread`](tools/archive_thread.md): Archive a thread. Tool description and parameter descriptions.
- [`attach_file`](tools/attach_file.md): Attach a file. Tool description and parameter descriptions (local server only).
- [`create_thread`](tools/create_thread.md): Create a thread. Tool description and parameter descriptions.
- [`delete_thread`](tools/delete_thread.md): Delete a thread. Tool description and parameter descriptions.
- [`finish_thread`](tools/finish_thread.md): Finish a thread. Tool description and parameter descriptions.
- [`get_asset`](tools/get_asset.md): Look at a picture. Tool description and parameter descriptions.
- [`get_page`](tools/get_page.md): Read a page. Tool description and parameter descriptions.
- [`get_responses`](tools/get_responses.md): Read responses. Tool description and parameter descriptions.
- [`help`](tools/help.md): Help tool. Tool description and parameter description.
- [`list_threads`](tools/list_threads.md): List threads for cleanup. Tool description and parameter descriptions.
- [`move_block`](tools/move_block.md): Move a block. Tool description and parameter descriptions.
- [`notify`](tools/notify.md): Progress note. Tool description and parameter descriptions.
- [`panel_url`](tools/panel_url.md): Side panel address. Tool description (the tool takes no parameters).
- [`put_asset`](tools/put_asset.md): Upload a picture. Tool description and parameter descriptions.
- [`put_block`](tools/put_block.md): Write one block. Tool description and parameter descriptions.
- [`put_blocks`](tools/put_blocks.md): Write several blocks. Tool description and parameter descriptions.
- [`remove_block`](tools/remove_block.md): Remove a block. Tool description and parameter descriptions.
- [`rename_thread`](tools/rename_thread.md): Rename a thread. Tool description and parameter descriptions.
- [`reply_to_comment`](tools/reply_to_comment.md): Reply to a comment. Tool description and parameter descriptions.
- [`resolve_comments`](tools/resolve_comments.md): Resolve comments. Tool description and parameter descriptions.
- [`set_state`](tools/set_state.md): Set a thread's state. Tool description and parameter descriptions.
- [`unarchive_thread`](tools/unarchive_thread.md): Unarchive a thread. Tool description and parameter descriptions.

## skills

The skills (`skills/*/SKILL.md`) are not here: they ship as skill folders, so they stay where they
are.
