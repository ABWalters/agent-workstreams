# Threadwrangler

Status pages that AI agents keep up to date, and that you answer from a browser or phone. The app
is called **Threadwrangler**.

> **Warning: the local server has no authentication.** Anyone who can reach the port can read every
> page, answer questions and wake agent sessions. Run it on `localhost` or a private network only. Never
> expose it to the public internet.

![Home on a phone](docs/design/2026-12-21-home-needs-you/shots/before-home-clear-390.webp)

There are two ways to run it. This readme is about the **local server**, for private use on your
own machine. A **hosted** Cloudflare mode behind sign-in is being built in
[`apps/cloudflare`](apps/cloudflare/README.md); it is partial and not deployed.

User docs: [features](docs/user/features.md) and
[deployment modes](docs/user/deployment.md).

## Quickstart

You need [mise](https://mise.jdx.dev) (it installs node, pnpm and bun from `mise.toml`).

```sh
git clone https://github.com/ABWalters/threadwrangler.git
cd threadwrangler
mise install
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open <http://127.0.0.1:8780/> and point your agent's MCP client at `http://127.0.0.1:8780/mcp`.
If the port is taken, set `THREADWRANGLER_PORT`. Settings are listed under [Run](#run).

## What it does

One long-running process that keeps thread status pages up to date. Agents call it over MCP;
you read the pages in a browser, answer Asks, tick ActionRequired items, approve messages and comment on a block.
Answers go back to the agent's OpenCode session.

- **MCP** at `/mcp` (Streamable HTTP, stateless; protocol revisions 2026-07-28 and the 2025
  stateless fallback, served by the SDK's `createMcpHandler`). Tools: `help`, `list_threads`,
  `create_thread`, `get_page`, `put_block`, `put_blocks` (atomic, with `reset`), `put_asset`
  (uploads a picture as base64), `remove_block`, `move_block`, `reply_to_comment`, `resolve_comments`, `notify`,
  `set_state`, `finish_thread`, `get_responses`, `attach_file` (see Attached files), `panel_url`, and the cleanup tools `rename_thread`,
  `archive_thread`, `unarchive_thread`, `delete_thread` (see Skills). `help` holds the
  rules and copyable MDX examples (topics such as `start`, `work`, `markdown`, `asking`, `responses`,
  `images`, `svg`, `diagrams`). The server's instructions are a pointer to the skills and `help`.
  Results that show a thread carry its page URL (`THREADWRANGLER_PUBLIC_URL`).
- **Side panel** at `/panel?to=<sessionID>`: Home for one session, 360 to 520 px wide, to keep beside
  the chat. It has the You, Agent and Snoozed pills, opens pages inside itself, and its
  composer starts a thread in that session. It follows the system's dark mode. An agent gets the
  address from the `panel_url` tool (OpenCode sends the session id it needs). The microphone works in
  a panel that is an iframe only if the host sets `allow="microphone"` on it, and the server is served
  from a secure origin (https or localhost).
- **Chat card** is one MCP App view (`src/mcp/card.html`, resource `ui://threadwrangler/card`): the
  thread's orb, its title, how many things need you, the first question and "Open", or
  "Finished." with the summary and how long it took. [DESIGN.md](DESIGN.md#chat-card) has the look.
  Nothing is answered in chat. It shows when a `put_block` or `put_blocks` call adds or rewords a
  question or action, and on `finish_thread`; no other tool declares a view. Hosts pick views
  from the tool, not the result, so other calls of those three tools get the view at zero height.
  OpenCode (experimental `mcp_apps` setting) still draws its own "Move to side panel" row above
  every view, empty ones included. "Open" asks the host to open the page (`ui/open-link`), which
  OpenCode's desktop app supports; if a host refuses, the card shows the address to copy.
- **Viewer** at `/` (Home: the threads only) and `/thread/<id>` (a page, where questions are answered).
  Live reload over `/events` (SSE). SSE does not replay missed events, so the viewer re-reads what
  it shows when the page is visible again, is shown from the back-forward cache, the network
  returns, or the stream reconnects.
- **Storage** under `THREADWRANGLER_ROOT` (default `~/.local/share/threadwrangler`): per thread
  `page.json`, `blocks/<id>.mdx`, `events.jsonl`, `assets/`. Plain files, no database. Whole-file
  writes go to a temp file and are renamed into place. A torn `events.jsonl` line, a thread whose
  `page.json` cannot be read, or a corrupt batch file is logged and skipped; the rest still lists
  and starts.

## Debugging

`pnpm threadwrangler explain <thread>` says why a thread has its status and what happened to it.
See [docs/debugging.md](docs/debugging.md).

## Attached files

`attach_file({thread, path, kind?, remove?})` puts a file from the owning session's repo on a
thread. The page shows a row where the text writes the path (a link inside a sentence), and
lists the rest under "Other files". A tap opens a full-screen reader; Markdown takes comments, other
types are read only. A comment reaches the agent with `file` and `lines`. A changed file marks its
row only. It never notifies you or marks the thread unread.

- The repo is the git repository holding the owning session's folder, as OpenCode reports it. A
  relative path is read in that checkout; an absolute one may be in any worktree registered with
  the same repository. It is listed by its path inside the checkout.
- When a file's worktree is removed, the server reads the same path in the main checkout and says so.
  If it is not there, the last copy stays, marked deleted.
- Allowed: Markdown, text, code, PNG, JPEG, GIF, WebP and PDF, up to 1 MB each, 30 per thread.
- Refused: paths outside the repo (links are resolved first), dotfiles and dot folders, files git
  ignores, `node_modules`, names or content that look like secrets, and hard-linked files. The
  rules are checked again on every read.
- The server keeps the last copy it read, under the data root, so a deleted file, a removed worktree
  or a finished thread still reads.
- **Risk:** the server has no sign-in. Anyone who can reach it can read attached files. Through
  `/mcp`, with the id of a known session, they can also attach and read any file of that
  session's repo that these rules allow. The secret checks catch common cases, not all.
- The hosted server does not take files yet.

## Skills and cleanup tools

The process and judgment live in two skills, one copy each as `skills/<name>/SKILL.md`:

- `threads`: when to open a thread, how to ask, read answers and keep the page current.
- `thread-cleanup`: find finished, stale, abandoned, duplicate and long-waiting threads,
  then fix them with the user's agreement.

`help` keeps the syntax; the skills do not repeat it, and a test runs their `mdx` examples through
the block validator. They reach agents three ways: the MCP Skills extension (SEP-2640, served from
the files by the SDK's `ext/skills`, as `skill://<name>/SKILL.md`), MCP prompts of the same names
for clients without it, and the plain folders.

Client support, checked on OpenCode 2.5.1 and Claude Code 2.1.348:

- OpenCode lists them as `<server>:<skill>` and loads them with no prompt.
- Claude Code loads them only when the server negotiates protocol 2026-07-28 (the `/mcp` page then
  shows a Protocol row and "View skills"); the 2025-only wiring this server had before shows none. It
  asks before each load (Allow once, Allow this version, Deny) outside auto mode. MCP skills are not
  available in `claude -p`.

Cleanup tools (none of them renews a lease, so a cleanup session does not take answers from the
agent working on a thread):

- `list_threads` returns `ageDays`, `waitingOnUser`, `waitingSince`, `waitingDays`,
  `lastUserActivityAt`, `openComments`, `needsYou`, `owner`, `holder` and `leaseActive`. Filters:
  `state` (`active`, `waiting`, `blocked`, `finished`, `archived`), `olderThanDays`,
  `waitingOnUser`. Archived threads show only with `state: "archived"`.
- `get_page` and `get_responses` take `peek: true`: read only, no lease renewal.
- `rename_thread` changes the title or summary and leaves the age alone.
- `archive_thread` hides a thread from Home (everything kept) and needs a reason. It refuses
  while a lease is live unless `force`. `unarchive_thread` undoes it.
- `delete_thread` removes the files for good. It works only on an archived thread and
  `confirm` must equal its id; otherwise nothing happens.

## Snooze and Archive

The user can put a thread away from Home or its page. Snoozed and archived ones are not counted,
not stale and send no push; both are listed under the cards.

- **Snooze** lasts 3 hours, until tomorrow or next Monday at 09:00, until a picked time, or until
  the agent replies. A new question from the agent ends it and sends the usual push.
- **Until the agent replies** has no time. Agents have no separate reply tool, so a reply is
  `resolve_comments` closing an open comment, or, once the agent was given something you sent,
  `set_state` waiting or blocked, or `finish_thread`. It pushes too. Notes and block edits do
  not end it.
- **Archive** lasts until Restore, or until the agent writes anything to the thread. The agent's
  session is told after the 6 s Undo window; an Undo sends it nothing.
- The viewer posts `{"action": "snooze" | "archive" | "end" | "restore" | "undo", "until": <time> | "reply"}` to
  `POST /api/threads/<id>/shelf`, behind the same Host and Origin guards as every write.

## Tidying by itself

The local server puts finished and abandoned threads away, silently: no push, and the agent is not
told. Each rule can be changed or turned off in Settings → Tidy up. Archived ones come back when the
agent writes. Nothing waiting on you is touched, nor anything snoozed.

- **Finished and read** is archived when you leave its page, with Undo.
- **Finished and not archived** that way is archived 7 days after the agent's last write.
- **With agent and quiet for 4 hours:** the server nudges it, at most twice, 4 hours apart, never during
  quiet hours or a pause. Each nudge wakes the session. At most one automatic nudge every 5 minutes
  goes out across all threads.
- **Still silent a day after the last nudge,** or its session is gone: archived, marked
  "agent stopped responding".
- **On the first start,** threads already quiet for over a day get one nudge each, the most
  recently quiet first, 5 minutes apart, then are archived a day later if still silent. Finished ones
  older than 7 days and ones whose session is gone are archived at once.

An Undo or Restore keeps a thread until its agent writes again. The rules are in
`packages/core/src/tidy.ts`; `tidy.json` in the data root records when tidying first ran.

## Settings and quiet times

Settings are in the app (⋯ → Settings) and, without the device ones, in the browser at `/settings`.
The server keeps them in `settings.json`, so one change covers every device.

- **Quiet days and hours**, and **Pause**. While quiet no push is sent. What comes in is held in
  `held.json`; when quiet ends the server sends one summary ("3 threads need you") counting only
  what still needs you, or nothing if you chose that. Hours past midnight belong to the day they
  start. The rules use one time zone, which follows the app's device when it is next opened.
- **Events:** a thread needs you (on), a thread finishes (off).
- **Voice:** the OpenAI key, languages and model. The key is write-only: it is tested, saved in
  `voice-key.json` (mode 0600) and never sent back or logged. Without a saved key the server's own
  is used. It can be changed or tested only by a request with a private host name and address
  (loopback, private or tailnet ranges; `*.ts.net`, `*.local` and single-label names). The OpenAI
  address is a server setting only.
- **Agents:** the nudge delay and the undo time. The environment variables are the fallback.
- **Test notification** reaches only the asking device and ignores quiet times.

Routes, behind the same Host and Origin guards as every write: `GET`/`PATCH /api/settings`,
`PUT`/`DELETE /api/settings/voice-key`, `POST /api/settings/voice-key/test`, `POST /api/push/test`.

## Batches

The viewer sends the user's responses as one batch: every Ask answer, ActionRequired done and
comment on a page, plus any free reply, submitted at once. A batch is all or nothing.

- `POST /api/threads/:thread/batches`, body `{ id?: string, items: Item[] }`. `id` is a batch id the
  viewer makes (a ULID). Posted again with the same id and items, it returns the stored batch
  (`201`, same body, no second wake). The same id with other items, in another thread, or
  after an undo returns `409`. Without `id` the server makes one. An Item is one of:
  - `{ kind: "answer", block, question?, choice: string[], text? }`: an Ask. `choice` holds option
    ids. A block with an `Asks` group takes one answer per question: `question` names the inner
    Ask's id, and it is rejected on a single Ask.
  - `{ kind: "done", block }`: an ActionRequired.
  - `{ kind: "comment", block, quote?, text }`: a comment on a block, optionally quoting it.
  - `{ kind: "reply", text }`: free text for the whole thread.
    Every item is checked against the page: the block exists, an Ask's option ids are valid, and the
    Ask is not already answered (including by an earlier item in the same batch). An answer counts
    only for the Ask it answered: it stores a fingerprint of the question and its options, so
    editing either reopens the question. If any item fails, nothing is stored and the response is
    `400` with `items: [{ index, error }]`, `index` being the item's position in the body.
- On success the response is `201` with `{ batch, holdUntil, holdMs }` (`holdMs`
  is what is left of the hold, for a client whose clock differs). The items are stored at once and
  show in `get_responses` with their `batch` id.
- **Undo:** `DELETE /api/batches/:id` before `holdUntil`, or up to a second after it, removes the batch's items and cancels its
  wake. It returns `204`. Undoing an undone batch returns `204` again. After the hold, for a batch
  that was sent, it returns `409`.
- **Hear of it:** after the hold (`THREADWRANGLER_HOLD_MS`, default 5000) the batch goes to one agent
  that subscribed to the `answers` event (see "Answers as events"). With no subscriber, and
  `THREADWRANGLER_WAKE_FALLBACK` on (the default), the owning session is woken directly once instead;
  the prompt lists every item in order and points at `get_page` and `get_responses`.
- A batch held across a restart is sent as soon as the server starts again. The batch record is
  written before its events, so a crash between the two is repaired on start.
- **Retry:** `POST /api/batches/:id/retry` sends an undelivered batch again now. It returns `202`;
  the outcome arrives as a change. A batch already sent returns `202` and is not sent again; held
  or undone batches return `409`.
- **Sent card:** the page shows the batches the agent has not yet written after (held, sent or
  undelivered), and the newest one it has. The first agent write (any page change or note) marks
  every sent batch as answered (`ackedAt` in the batch record), so the card survives a reload or
  a restart. Home shows the pending count.
- SSE `/events` emits a `change` event with `batch: { id, state }` when a batch lands
  (`landed`), is undone (`undone`) or is sent to the session (`sent`).

## Answers as events

The server does not have to call into an agent. It serves one MCP event, `answers` (SEP-3415, an
experimental SDK extension; protocol revision 2026-07-28, which `/mcp` serves next to 2025-11-25).
An agent subscribes with `{ thread, session? }` by poll (`events/poll`) or push
(`events/stream`) and is told, with ids only, that a batch is ready: `{ thread, batch, count }`.
`batch` is the batch number in the thread and is the cursor. The agent reads the answers with
`get_responses`, which also records the pickup.

- **Visibility.** A batch is visible to subscribers and to `get_responses` only after its hold.
  An undone batch never is, and batch numbers go on after it.
- **Routing.** Per batch, after the hold, exactly one subscription is chosen: the fresh lease
  holder if it subscribed, else the owner, else any subscriber. Sessions match exactly, so a
  holder is never served through the owner's subscription. The choice sticks until the agent
  reads the batch. If that subscription ends first, the batch is routed again. With no
  subscriber the batch waits as undelivered with the reason "no agent is listening"; the page
  says so, and the next subscription takes it.
- **Cursors.** A new subscription starts at now, but still hears of batches waiting for it. A
  cursor resumes after that batch number. When the client asks for no events older than
  `maxAgeMs`, stale batches become one fresh event naming the newest.
- **Reopening.** Finishing a thread keeps its subscriptions. A reply to a finished thread sets it
  `active` (the agent's turn) and is routed like any other; the event carries `text` and each
  response `reopened: true`. Undo finishes it again.
- **Ends.** After a restart subscriptions are gone;
  batches routed to one and not yet read wait again for the next subscriber.
- `create_thread` returns the arguments and how to subscribe in OpenCode (an automation with
  an event trigger) and in Claude Code (`McpEvents`); the server instructions and `help` topic
  `listening` say the same.

Observed with real clients: OpenCode v2.5.1 subscribes by push and resumes after a server restart;
Claude Code 2.1.348 subscribes by push, needs a human to approve the subscription, and stops
waking the agent after 20 events with no user message (later batches stay unread and are
announced again to the next subscriber).

## Nudge a stale thread

A thread is **stale** when it is not finished, archived or blocked, it is the agent's turn
(active, "with agent", or a send with no reply), and the agent has written nothing for 30 minutes
(`STALE_MINUTES` in `src/hub/stale.ts`; env `THREADWRANGLER_STALE_MINUTES`). A write is a block, a
state change, a note, a resolution or the finish. A send with no reply counts from the send. Home
entries and thread views carry `stale: { since, minutes }` (null when not stale) and the
user's nudges (`nudge`, `nudges`).

A stale card on Home and a stale page show a **Nudge** button ("Idle 2 h · Nudge"). It posts
`POST /api/threads/<id>/nudges` with a client id (a ULID, like a batch id; a repeat returns the first
result). A nudge is a batch record with `nudge` set and no items: it is routed and woken exactly
like answers, but it is not a send, never hands over the turn and is never retried. A subscriber
to `answers` hears it as `{ kind: "nudge", count: 0, text }`; with no subscriber the holder or owner
session is woken directly (`WAKE_FALLBACK`). The text is short and asks for exactly one of:
finish, an ActionRequired block, an Ask or Decision, or a `notify` status. The result is
`delivered`, `no_listener` or `failed` (with the reason), and a failed nudge may be tapped again at
once. One delivered nudge per thread per 10 minutes (`NUDGE_COOLDOWN_MINUTES`); then the
button reads "Nudged 00:12" and is disabled. Nudges show in the page's Updates ("You nudged at
00:12"). An agent reads the rules in `help` topic `nudges`.

## Start a thread from Home, and dictation

- `GET /api/sessions` lists the sessions the server knows (owners and holders of threads, recipients,
  any session that called): title and folder from the local OpenCode server (cached), last seen from
  the last server call, and `online`, `gone` or `unknown`. `lastUsed` is the last recipient. A gone
  session stays in the list and cannot be chosen.
- `POST /api/requests` `{ id?, to, text, subject? }` (`id` is `req_` and a ULID; the same id again
  returns the stored request) holds a message for `THREADWRANGLER_HOLD_MS` (undo with
  `DELETE /api/requests/:id`), then wakes the session: "Please start a thread based on this
  message", with a request id. The session calls `create_thread` with `request`; the new
  thread carries that id and Home's waiting card turns into it. States: held, waiting,
  undelivered, started. `POST /api/requests/:id/retry` (optional `{ to }`) sends it again, to
  another session if asked. Requests are stored under `<root>/_requests/`.
- `POST /api/transcribe` `{ audio (base64), mime, seconds }` returns `{ text }`: at most 5 minutes and
  4 MB, webm, mp4, m4a, ogg, wav or mp3, one at a time, about 90 minutes of audio a day (in memory),
  nothing stored. It uses OpenAI `gpt-transcribe` with the key from `THREADWRANGLER_OPENAI_API_KEY`, else
  `OPENAI_API_KEY`, else `openaiApiKey` in `THREADWRANGLER_CONFIG` or `<root>/config.json`. A key saved in Settings comes before these. The key is never sent to a
  client or logged. Without one it answers 503.
  `THREADWRANGLER_TRANSCRIBE_MODEL` and `THREADWRANGLER_OPENAI_BASE_URL` override the model and the API base.
  `THREADWRANGLER_TRANSCRIBE_LANGUAGES` (or `transcribeLanguages` in the config file) is an optional
  comma-separated hint such as `en,fr`; without it the service detects the language.

## Owning session

OpenCode sends the calling session's id in each MCP request's `_meta["ai.opencode/sessionID"]`.
`create_thread` records the root of that session's parent chain (the main chat) as the
`owner`, and the caller as `createdBy`. Subagents may create threads; answers still go to the
main chat. Parents are looked up through the local OpenCode server and cached. If the lookup
fails, the caller is used as owner and a warning is logged. Threads made before roots were
tracked move to their root the next time they are woken or the server starts.

**Lease.** Every server call that names a thread (`put_block`, `notify`, `set_state`, `get_page`
and so on) renews the calling session's lease on it, for `THREADWRANGLER_LEASE_MS` (default 15 min).
While the lease is fresh, a batch goes to the holder, which is the working subagent, if it
subscribed; otherwise to the owner, the main chat. With the direct wake as the fallback, the same
order applies to waking, and a holder that cannot be woken falls back to the owner. The wake prompt
says where the batch went. While you call the server about a thread, answers come to you; after
15 min of silence they go to the main chat.

A batch wakes the owner through the local OpenCode server: `@opencode/client`'s `Service.discover()`
reads the registration file (`$XDG_STATE_HOME/opencode/service.json`) for the URL and password.
`session.prompt` with `delivery: "queue"` starts the turn. If the wake fails, the batch is still
stored as `undelivered`. The viewer says so on the page, and the server retries it on the next start.

Override the target with `OPENCODE_SERVER_URL` and `OPENCODE_SERVER_PASSWORD`.

## Whose turn

Sending puts the thread with you until you post something that needs the user. The turn is
derived from the record, not set by the agent: a sent batch moves it to **with agent**; a new or
changed unanswered Ask, a wait or block state, or an undelivered wake moves it back to **needs you**.
Plain content, notes and resolved comments keep it with the agent.

## Pages: current state and archive

A page shows its current blocks. `put_blocks` with `reset` archives the current blocks and
replaces them in one call; an invalid block rejects the whole call. `remove_block` archives too.
Archives keep the blocks and their comments and are read only, under "Earlier version" on the page.

Comments follow their block. Changing a block's content marks its comments **outdated**;
`resolve_comments` marks them **resolved**. Both collapse under the block. The agent answers inside a
comment with `reply_to_comment`, you reply there (the reply goes with Send), and you can resolve or
reopen a comment yourself (`POST /api/threads/<id>/comments/<comment>` with `{"resolved": true}`),
which wakes nobody. An unsent draft on a
changed block is kept and flagged as stale.

**Old comments and answers show only while their block is still on the page.** To retire a
discussion, remove or replace the block. Comments, answers and drafts on a block that was removed or
archived (by `remove_block` or a `put_blocks` reset) leave the live page: they are in the archive
only, and the pending count and Home counts ignore them. An unsent draft on a removed block is
dropped, with a one-time notice.

Answered questions collapse to one row (check, question, answer); a click opens them read-only.

Override the target with `OPENCODE_SERVER_URL` and `OPENCODE_SERVER_PASSWORD`.

## MDX

Blocks may use `Notification`, `Ask` (with `Option` children), `Asks` (a group of `Ask`s),
`Image` (`file="/abs/path"`, `asset="…"` from `put_asset`, or `svg="…"`), `Html` (below), `ActionRequired` (`<ActionRequired label="short title">instructions</ActionRequired>`: the label is a title, the instructions may be a list), `Steps` (`<Steps>` of `<Step who= when=>text</Step>`, one line each, which the user can leave out; a step is identified by its owner, time and text, so reordering keeps the step that was left out), `Decision` and `Decisions` (a Decision waiting for the agent: `<Decision question= by= at= reason= actedOn= supersededBy=>answer</Decision>`), GitHub-flavoured Markdown (below), and
fenced `mermaid` and `svg` diagrams.
A page is the current state of the thread, not its history. A Decision stays on the page only
until the agent's next page write (put, remove or move a block, or finish), then reads under Earlier
version; sending the same question and answer again does not bring it back. State changes,
notifications and comments do not count. A Decision with `actedOn=` or `supersededBy=` is archived
at once. A Decision never counts as needing the user.

No `import`, `export` or `{expressions}`. The finish summary (`<Finished>`) is set only by `finish_thread`. A bad
block is rejected with its id and line.

### GitHub-flavoured Markdown

Markdown blocks take GFM: tables with alignment, task lists, `~~strikethrough~~`, autolinks,
footnotes, blockquotes, nested lists, hard breaks, rules, fenced code, reference links and
headings with anchors (`[jump](#the-heading)`). On top of that:

- **Links** are `[text](url)`. A web link opens in a new tab (`target="_blank"`,
  `rel="noopener noreferrer"`, a small arrow); `#anchors`, footnotes and in-app `/thread/…` links stay in
  the page, as does `mailto:`. `javascript:`, `data:` and any
  other scheme render as plain text. This holds inside Decision and Notification text too.
- **Alerts:** a blockquote that starts `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or
  `[!CAUTION]` is a callout with an icon and a title.
- **Collapsibles:** `<details>` with an optional `<summary>` and `open`, as a native element with a
  turning chevron. Markdown works inside; `Ask`, `Asks`, `ActionRequired` and `Steps` do not.
  The only other HTML is `<br />`, `<kbd>`, `<sub>` and `<sup>`; any other tag or attribute is
  rejected when the block is written (the parser reads the rest as MDX, so there is no raw HTML).
- **Images:** `![alt](4f2a9c0b1d3e.png)` shows a `put_asset` upload. Remote images are refused
  because the page's CSP blocks them.
- **Diagrams:** a `mermaid` fence is drawn on the server with Pele (every Mermaid diagram type, one
  no browser code and no extra download, invalid source rejected at write, palette from
  `Diagram.css`). An `svg` fence (below) shows a drawing.
- The soft length warning counts prose only: fenced code, diagrams, table rows and `<details>`
  bodies are left out.

An example page body (agents get it from `help` topic `markdown`):

````mdx
> [!IMPORTANT]
> **Which database for the queue?** The worker needs a durable queue before Friday. Redis is quick
> to add but loses jobs on restart; Postgres is slower but already runs. Evidence:
> [the load test](https://example.com/load-test) and [PR 41](https://example.com/pull/41).

<details>
<summary>Numbers behind the options</summary>

| Option   | Jobs per second | Loses jobs on restart |
| :------- | --------------: | :-------------------- |
| Redis    |          12,000 | Yes                   |
| Postgres |             900 | No                    |

```mermaid
flowchart LR
  A[Web] --> B{Queue} --> C[Worker]
```

</details>

<Ask question="Use Postgres for the queue?">
  <Option id="postgres" recommended>Yes, Postgres</Option>
  <Option id="redis">No, add Redis</Option>
</Ask>
````

Agents are told to write for a reader with little context: each decision says what it is about,
why it matters, the options and what each costs, and links its evidence, with the one-line `Ask`
kept short by putting the context in the block above it.

### Length limits

Questions, options, decisions, notes, titles and summaries are short, and the server checks that on
write: a question or a decision is one line, and a note is at most 200 characters. An over-long
value is rejected with its limit and its actual length. A long Markdown block is saved with a
warning (code, diagrams, tables and `<details>` do not count). A page over its soft size limit (live blocks or prose characters) is also saved, with a warning to check that the page is up to date and on one topic. Stored content is never rejected on read. The numbers live in `src/mdx/limits.ts`; agents
read them with `help` topic `limits`.

### Mermaid diagrams

A fenced ` ```mermaid ` block in any Markdown is a diagram. The server renders it with
[Pele](https://pele.run) when the block is written, so an invalid diagram rejects the call with
Pele's message and its line. Source is capped at 20,000 characters. Diagrams take the palette
from `src/ui/components/Diagram.css`, and flow, sequence and state diagrams are restyled by
`packages/pages/src/restyle.ts`; a wide one is drawn to fit a phone, or scrolls sideways. Use one where it explains
flow, ownership, sequence or state better than prose: keep it to about 15 nodes. Prefer `flowchart TD`:
a left-to-right chart of more than about four steps is wider than the reading column and scrolls.

### Pictures and SVG

An SVG is written in a fenced `svg` block (its text is the SVG; `alt="…"` in the fence is the alt
text), or in `<Image svg="…">`. The fence is easier: quotes need no escaping.

````mdx
```svg alt="Three steps"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80">…</svg>
```
````

- The SVG is read as XML and checked against an allowlist of elements and attributes
  (`src/mdx/svg.ts`). The server stores and shows the canonical form it writes back, never the text
  sent. A refused construct rejects the call and names the element or attribute.
- Allowed: shapes, `text`, `g`, `defs`, gradients, patterns, markers, clip paths and masks; `use`
  only with `href="#id"`; a `style` element with plain CSS rules. Refused: `script`, event handlers,
  `foreignObject`, `animate`/`set`, `image`, links, any `href` or `url()` other than `#id`, CSS
  `@` rules and backslashes, DOCTYPE, and entities other than the five XML ones. It needs a `viewBox`
  (or `width` and `height`) and is capped at 200 KB.
- An SVG is shown as an `<img>` data URL, so it runs nothing and loads nothing. It takes no colours
  from the page and its text cannot be selected.
- Pictures from a path (`file=`) are copied in. An agent that cannot give the server a path uploads the
  file with `put_asset` (base64, png, jpg, gif, webp or svg, up to 5 MB, the same type checks), then
  writes `<Image asset="…" alt="…" />` with the name it returns.
- There are no remote pictures: `<Image src="https://…">` is refused, so a page never loads a web
  address and cannot change after review.

### Code, diffs and comments on lines

A fenced code block gets a title bar (copy, expand), line numbers and syntax colours (js, ts,
json, html, css, sh, py, java, yaml; another language is plain text). Options follow the language:
`title="src/a.ts" start=10 hl=12,14-15`. Past 400 lines it folds to 20 with "Show all". The server
tokenises at write time and the viewer shows the tokens as text, never markup.

A fenced ` ```diff ` block holds a unified diff of any number of files (`title=`, `fold="dist/ x/"`
for path prefixes that start folded). It shows one section per file with a status tag and `+/−`
counts, per-hunk folds, word marks on paired lines, and starts lock files, files over 400 rows and
folded paths closed (a file with an open comment starts open). A diff that does not parse, has no
hunks or whose hunk counts do not match is rejected with its line. For a diff over the 64 KB block
cap, `<Diff file="/abs/x.diff" />` imports a `.diff` or `.patch` file (1 MB, UTF-8, must parse) as
an asset, served as `text/plain`; the viewer parses it on screen.

Clicking a line number comments on that line. The comment carries an `anchor` (`code:<n>:<line>`,
`diff:<n>:<path>:<line>` with `-<old line>` for a removed line, `...:@<k>` for a hunk, no suffix
for a file; `<n>` is the fence's place in the block) and the line text as `quote`. `anchor` is on
the stored response (`get_responses`), the comment, and the Sent card line. A bad anchor rejects the
batch. See `src/shared/anchor.ts` and the `code` help topic.

A comment on one piece of a longer block (a heading, paragraph, list item, table and so on) carries
`part:<kind>:<n>[:<heading>]` as its `anchor` and the piece's opening words as `quote`.

### Html: live component previews

`Image` is a picture: a screenshot or a diagram. `Html` is a live preview of a component, such as a
card whose layout matters. Write it inline, or point it at a file:

```mdx
<Html height="420">
  <style>.card { border: 1px solid #ddd; border-radius: 12px; padding: 16px }</style>
  <div class="card">Question for you</div>
</Html>

<Html file="/abs/path/card.html" height="300" />
```

- The body is raw HTML, CSS and JavaScript, up to 1 MB. The server stores it as an asset
  (`assets/<hash>.html`) and keeps a self-closing `<Html file=…>` in the block.
- The page is served with a strict CSP (`default-src 'none'`, inline scripts and styles only, no
  network) and sandboxed (`sandbox="allow-scripts"`, never `allow-same-origin`), so it cannot call
  the server or the network. It reports its height to the viewer; `height=` (40 to 2000) is the start.
- Comments work on an Html block like any other block.

A single question is a plain `Ask`. Group related questions in one `Asks` when the user should answer
them together, for example the parts of one decision:

```mdx
<Asks title="Design">
  <Ask id="home" question="Where does it live?">
    <Option id="a">Home</Option>
    <Option id="b">Page</Option>
  </Ask>
  <Ask id="undo" question="Undo for how long?">
    <Option id="a">Hold</Option>
    <Option id="b">Forever</Option>
  </Ask>
</Asks>
```

An `Asks` group holds at least two `Ask`s, each with a unique `id` (lowercase letters, digits and
dashes). Keep unrelated questions in separate blocks. The viewer shows the group as one stacked
card with "2 of 3 answered"; each question is its own answer, and "needs you" counts each
unanswered question.

## Phone

The viewer installs as a Home Screen app on iOS (manifest, icons, a shell-only service worker,
safe-area and touch layout). The worker and Web Push need HTTPS: an HTTPS reverse proxy on a private network in
front of the server, and its name in `THREADWRANGLER_ALLOWED_HOSTS`. See [`docs/pwa.md`](docs/pwa.md), which also holds
the plan for "needs you" push notifications.

## Security

There is no sign-in in v1. The server checks what it can about each request:

- **Host.** A request must name a host the server answers to: `localhost`, `127.0.0.1`, `::1`, the
  bound `THREADWRANGLER_HOST` (unless it is a wildcard), and the names in `THREADWRANGLER_ALLOWED_HOSTS`
  (comma-separated, for example the proxy's private name, which has no
  port). Other hosts get `403`. This stops DNS rebinding.
- **Origin.** When a browser sends an `Origin`, it must be one of those hosts, so a page on another
  site cannot read the server or send answers. MCP clients send no `Origin` and pass.
- **JSON writes.** `POST`, `PUT`, `PATCH` and `DELETE` under `/api`, and `POST /mcp`, must send
  `Content-Type: application/json`, or the request gets `415`. A plain HTML form cannot send that.
- **CSP.** The viewer runs only its own scripts and styles, with no network except the server. Served
  images and SVG get `default-src 'none'; sandbox`. `<Html>` pages keep their own strict CSP and
  sandbox.
- **Links and SVG.** Markdown links and `Decision actedOn=` keep only `http`, `https`, `mailto`,
  paths and `#anchors`; other schemes show as plain text. An SVG (an `svg=` value, an `svg` fence, or
  an SVG file or upload) passes an allowlist at write time and is stored in its canonical form. It is
  shown as an `<img>` data URL, so it is never parsed into the page. See "Pictures and SVG".
- **`file=` and uploads.** The real path (symlinks resolved) must be under your home or temp folder,
  and the bytes must match the extension: a PNG must start with the PNG signature, and SVG or HTML
  must be text with the markup it names. A text file named `.png` is refused. `put_asset` applies the
  same byte checks to uploaded pictures.

Still bind to a private interface: these checks limit who may ask, not who can connect.

## Run

```sh
pnpm install --frozen-lockfile
pnpm build                    # viewer (dist/viewer)
THREADWRANGLER_HOST=<bind-ip> THREADWRANGLER_PORT=8780 THREADWRANGLER_HOLD_MS=5000 bun src/server/main.ts
```

| Variable                       | Default                         | What it does                                                          |
| ------------------------------ | ------------------------------- | --------------------------------------------------------------------- |
| `THREADWRANGLER_HOST`          | `127.0.0.1`                     | Address to bind; also an allowed Host name unless it is a wildcard.   |
| `THREADWRANGLER_PORT`          | `8780`                          | Port.                                                                 |
| `THREADWRANGLER_ALLOWED_HOSTS` | (none)                          | Extra host names the server answers to, comma-separated.              |
| `THREADWRANGLER_PUBLIC_URL`    | `http://<host>:<port>`          | The address people open; used in tool results.                        |
| `THREADWRANGLER_ROOT`          | `~/.local/share/threadwrangler` | Where threads are stored.                                             |
| `THREADWRANGLER_HOLD_MS`       | `5000`                          | How long a batch can be undone before the session is woken.           |
| `THREADWRANGLER_LEASE_MS`      | `900000`                        | How long a working subagent keeps answers after its last call.        |
| `THREADWRANGLER_STALE_MINUTES` | `30`                            | Minutes without an agent write before Nudge shows.                    |
| `THREADWRANGLER_WAKE_FALLBACK` | `1`                             | `0` stops the direct OpenCode wake; a batch with no subscriber waits. |

As a user service (systemd), with `<checkout>` and `<bind-ip>` filled in on the host:

```ini
[Unit]
Description=threadwrangler
After=network-online.target
Wants=network-online.target

[Service]
Environment=THREADWRANGLER_HOST=<bind-ip>
Environment=THREADWRANGLER_PORT=8780
WorkingDirectory=<checkout>
ExecStart=<bun> src/server/main.ts
Restart=on-failure

[Install]
WantedBy=default.target
```

## Check

`pnpm typecheck`, `pnpm test`, `pnpm lint` (Biome plus the design guard in `scripts/lint-design.ts`),
`pnpm build`. Design rules are in `DESIGN.md`; past design
exploration boards are archived in `docs/design/`.

## iOS app and push notices

[`apps/ios`](apps/ios/README.md) is a thin native shell around the viewer. The viewer talks to it
through `src/shared/bridge.ts` and works unchanged in a browser.

Notifications are off until you turn them on: on the phone (Settings, this device) and for an event
("An agent needs you", "A thread finishes"). "Needs you" sends at most one notification every 30
minutes across all threads, and none within 5 minutes of using the app; what waits is told
together as a count. Finishes are not throttled that way (at most one a minute per thread).
Quiet times hold both (see Settings). The text is one fixed line or a count; it passes through
Expo's push service and Apple, and names the
thread only by a salted hash that `/p/<hash>` resolves. With no registered phone the server
sends nothing outside.

- `POST` and `DELETE /api/push/tokens` with `{ "token": "ExponentPushToken[...]" }`, behind the
  same Host, Origin and content type guard as every write.
- Tokens are stored in `push.json` in the data root. Tokens Expo reports as gone are dropped.
- **Risk:** the server has no sign-in, so anyone who can reach it can register a phone. They would
  learn when something needs you, not what. At most 5 tokens are kept and the oldest makes way, so
  a stranger could also push yours out until your app next opens. Keep the server private; delete
  `push.json` to start over.

## Licence

MIT, see `LICENSE`. Third-party notices, including the fonts in `design/fonts/`, are in
`THIRD_PARTY_NOTICES.md`. To contribute, see `CONTRIBUTING.md`.
