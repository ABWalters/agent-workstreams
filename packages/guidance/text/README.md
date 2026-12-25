# Agent-facing text

Every word an agent reads from Threadwrangler is one of these Markdown files. The loader is in
`packages/guidance/src`; the decision is in [docs/decisions](../../../docs/decisions/2026-12-25-agent-text-in-markdown.md).

## Format

YAML frontmatter: `name` (the file name), `title`, `description` (what it covers and when an agent
should load it; the help index is built from these), and an optional `max_chars`. Then `##` sections
and `###` items. Code asks for a section by its heading and fills `{{placeholders}}`. A missing value,
an over-long section or an unknown key fails the tests.

To add a file: write it here, then add an import and an entry in `packages/guidance/src/files.ts`.
The tests fail if a file is missing from that list, or if one is listed but not on disk.

## instructions/

What the MCP server tells every agent when it connects.

- [`panel`](instructions/panel.md): The side-panel hint, appended to the server instructions when the hub has a side panel. Load it when you change the panel.
- [`server`](instructions/server.md): The server instructions every agent gets on connect: the thread rules and where to find help. Load it before you change what agents are told first.

## hints/

Text the hub writes for an agent: routing, nudges, reminders, prompts.

- [`answers-event`](hints/answers-event.md): The answers event: the fields that say a batch of answers is ready. Load it when you handle that event.
- [`archived`](hints/archived.md): The prompt a session gets when the user archives a thread that session worked on. Load it when that prompt is changed.
- [`listen-steps`](hints/listen-steps.md): How to subscribe to the answers event in OpenCode and Claude Code. Load it when you create a thread or set up listening.
- [`nudge`](hints/nudge.md): The prompt a session gets when the user nudges an idle thread. Load it when a nudge arrives or its wording changes.
- [`outdated`](hints/outdated.md): The note after a page write that names blocks unchanged for a while. Load it when that note is changed.
- [`peek`](hints/peek.md): The peek line in the get_page and get_responses descriptions. Load it when you change those tools.
- [`routing`](hints/routing.md): The routing sentence in the server instructions and the tools that read responses. Load it when you change where answers go.
- [`title`](hints/title.md): The note after a page write when a thread has changed a lot since it was titled. Load it when that note is changed.
- [`upkeep`](hints/upkeep.md): The note on a tool reply for pages with answers the session has not followed up. Load it when that note is changed.
- [`wake`](hints/wake.md): The prompt that wakes a session with the user responses. Load it when a wake prompt is changed.

## help/

The help tool topics: rules and copyable examples. A help topic's frontmatter also has `group`,
`tasks` (the task index in the help tool's description is built from it) and `covers` (the components
and fences it explains; validation errors point at it).

- [`asking`](help/asking.md): Ask, Asks, ActionRequired and Decision blocks: how the user answers, what a skip means, how to read answers. Load it before you ask the user anything.
- [`code`](help/code.md): Code fences, diffs and the Diff file block: their options, comment anchors and size limits. Load it before you show a diff or a large code block.
- [`diagrams`](help/diagrams.md): Mermaid diagrams in a fence: when a diagram beats prose, and its size limit. Load it before you add a flow, sequence or state diagram.
- [`files`](help/files.md): attach_file and file paths in a block: which files may be attached and how comments on them come back. Load it before you attach a plan or other file to a thread.
- [`images`](help/images.md): Image, Html and put_asset: showing pictures and live previews, and which paths and addresses are allowed. Load it before you show a picture or preview on a page.
- [`limits`](help/limits.md): Every length limit on blocks, titles, notes and pages, and what a length error says. Load it when a write is rejected or warns about length.
- [`listening`](help/listening.md): Subscribing to the answers event after create_thread, and which session gets a batch. Load it when you create a thread or set up listening.
- [`markdown`](help/markdown.md): What is particular to our Markdown: links, callouts, folds, the allowed HTML, pictures, and the context rule for writing. Load it before you write prose in a block.
- [`messages`](help/messages.md): Message blocks: an email or chat you draft for the user, and the approval steps before anything is sent. Load it before you write a Message or act on a message response.
- [`nudges`](help/nudges.md): What a nudge is and the one thing to do about it: finish, ask, report a block, or give a status line. Load it when a nudge arrives.
- [`requirements`](help/requirements.md): The gherkin block for how a product behaves: when to use it, its only allowed lines, and one example. Load it before you write a gherkin block.
- [`responses`](help/responses.md): The get_responses tool: response kinds, comment anchors, pictures, and when a send arrives. Load it before you read the user's answers, comments or messages.
- [`start`](help/start.md): How to run a thread and write a page: when to open one, keeping it current, block rules and every component. Load it before your first write on a thread.
- [`svg`](help/svg.md): The fenced svg block: what is allowed, what is refused, and how the server makes it canonical. Load it before you draw an SVG.
- [`work`](help/work.md): WorkInProgress, Steps, Status and Notification: showing what you are doing, a plan and a state. Load it before you start a long task or report progress.

## tools/

One file per MCP tool: its description and parameter descriptions.

- [`archive_thread`](tools/archive_thread.md): The archive_thread tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`attach_file`](tools/attach_file.md): The attach_file tool: its description and parameters, as an agent sees them (local server only). Load it before you change that tool.
- [`create_thread`](tools/create_thread.md): The create_thread tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`delete_thread`](tools/delete_thread.md): The delete_thread tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`finish_thread`](tools/finish_thread.md): The finish_thread tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`get_asset`](tools/get_asset.md): The get_asset tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`get_page`](tools/get_page.md): The get_page tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`get_responses`](tools/get_responses.md): The get_responses tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`help`](tools/help.md): The help tool's description and parameters. Load it when you change the help tool.
- [`list_threads`](tools/list_threads.md): The list_threads tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`move_block`](tools/move_block.md): The move_block tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`notify`](tools/notify.md): The notify tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`panel_url`](tools/panel_url.md): The panel_url tool: its description and parameters, as an agent sees them (no parameters). Load it before you change that tool.
- [`put_asset`](tools/put_asset.md): The put_asset tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`put_block`](tools/put_block.md): The put_block tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`put_blocks`](tools/put_blocks.md): The put_blocks tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`remove_block`](tools/remove_block.md): The remove_block tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`rename_thread`](tools/rename_thread.md): The rename_thread tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`reply_to_comment`](tools/reply_to_comment.md): The reply_to_comment tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`resolve_comments`](tools/resolve_comments.md): The resolve_comments tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`set_state`](tools/set_state.md): The set_state tool: its description and parameters, as an agent sees them. Load it before you change that tool.
- [`unarchive_thread`](tools/unarchive_thread.md): The unarchive_thread tool: its description and parameters, as an agent sees them. Load it before you change that tool.

## Skills

The skills (`skills/*/SKILL.md`) are not here: they ship as skill folders, so they stay where they
are.
