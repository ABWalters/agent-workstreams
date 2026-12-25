// The help tool's topics. The MCP instructions stay short and point here; each topic has the rules
// and copyable MDX examples. Every example is checked by the real block validator in a test, so a
// rule change that breaks an example fails the build. The length limits come from mdx/limits.ts.

import { LIMITS, MESSAGE_LIMITS, OUTDATED_REVISIONS } from "@threadwrangler/rules"

import { LISTEN_STEPS } from "./listen.ts"

export type Example = { title: string; mdx: string }
export type Topic = { name: string; title: string; body: string; examples: Example[] }

const FILE_IMAGE = "/abs/path/to/screenshot.png"
const FILE_HTML = "/abs/path/to/card.html"
const FILE_DIFF = "/abs/path/to/changes.diff"

const limit = (n: number) => `${n} characters`

export const TOPICS: Topic[] = [
  {
    name: "workflow",
    title: "The workflow",
    body: `The workflow is the \`threads\` skill: when to open a thread, how to ask, how to read answers and keep the page current. It is the skill \`threads\` (\`skill://threads/SKILL.md\`) or the MCP prompt of that name. To tidy threads, use \`thread-cleanup\`.

A message that starts "Please start a thread based on this message" carries a request id: pass it as \`request\` to \`create_thread\`, so the user's Home shows the new thread as the answer.

Syntax in one line: \`list_threads\`, \`create_thread\`, \`put_block\` or \`put_blocks\`, an \`Ask\` to ask, \`get_responses\` then \`resolve_comments\` to answer back, \`finish_thread\` at the end.

One thread per goal. The title names the goal. A new goal gets a new thread whose page links the old one. When the goal is reached, call \`finish_thread\`. If a write's reply says the thread has changed a lot since it was titled, rename it (\`rename_thread\`) if it still names the goal, or start a new thread.

Never leave a question, decision, proposal, blocker, merge or deploy request, credential or action request, or next step only in chat. Write it on a thread page first (an \`Ask\`, \`Decision\` or \`ActionRequired\` block, on an existing page or a new one), then mention the page in chat. A missing "Needs you" item is a bug.

Keep the page current: replace an answered question with a one-line \`Decision\`, update the status when PRs or reviews change (tool replies name answered pages you have not updated), and call \`finish_thread\` when the work is done. Before you end a turn that asks the user for something, check that it is on a page. When you create a PR or ask to merge, put the PR list and the merge question on a thread.`,
    examples: [
      {
        title: "A merge question on a page",
        mdx: `<Ask question="Merge PR #15 now?">
  <Option id="yes" recommended>Yes, merge</Option>
  <Option id="no">Not yet</Option>
</Ask>`,
      },
    ],
  },
  {
    name: "blocks",
    title: "Blocks and MDX",
    body: `A block is one piece of the page. Its id is lowercase letters, digits and dashes, and it is at most 64 KB. Its MDX may use:

- GitHub-flavoured Markdown: headings, lists, task lists, tables, links, footnotes, alerts, \`<details>\`, code and diagrams. Call help with topic "markdown" for the syntax and the writing rules.
- Fenced \`gherkin\`: how a product behaves, as rules and scenarios; see the "requirements" topic.
- Fenced \`timeline\`: what happened when, one run or two compared; see the "timeline" topic.
- \`Notification\`: a short note inside the block.
- \`Status state="active"\` (or \`waiting\`, \`blocked\`, \`finished\`): a state label.
- \`WorkInProgress\`: what you are doing now; see the "work" topic.
- \`Steps\` with \`Step\` children: a plan, one line per step, each with an optional \`owner\` and \`when\`. The user can leave a step out. A plan never counts as needing the user.
- \`Decision\`: a settled question, written after you acted on the answer. Set \`actedOn=\` or \`supersededBy=\` and it is archived at once.
- \`Decisions\`: a compact list whose children are \`Decision\` elements.
- \`Ask\`, \`Asks\`, \`ActionRequired\`: see the "asking" topic. \`Message\`: see "messages".
- \`Image\`, \`Html\`: see the "images" topic. Fenced \`mermaid\` code: see "diagrams". Fenced code and \`diff\`, and \`<Diff file=>\`: see "code".

Not allowed: \`import\`, \`export\`, \`{expressions}\`, raw HTML other than the tags in "markdown", and any component not listed here. A bare \`<\` or \`{\` in text is read as code: write \`&lt;\` or wrap it in backticks. A rejected block names its line and the rule it broke. Fix it and send the call again; a bad block rejects the whole \`put_blocks\` call.

Changing a block's content marks its earlier comments outdated. Removing a block archives it with its comments under "Earlier version". Length limits: call help with topic "limits".`,
    examples: [
      {
        title: "A plan the user can trim",
        mdx: `<Steps>
  <Step owner="Agent" when="today">Swap the theme file to the new tokens</Step>
  <Step owner="Agent" when="Friday">Update the screenshots</Step>
</Steps>`,
      },
      {
        title: "A settled decision, archived once acted on",
        mdx: `<Decision question="Which palette?" by="you" at="2026-12-21T14:52" reason="Matches the brand" actedOn="https://example.com/commit/abc123">The warm palette.</Decision>`,
      },
      {
        title: "A note and a state",
        mdx: `<Status state="waiting" />

<Notification>Tests pass on the branch. Waiting for a decision on the copy.</Notification>`,
      },
    ],
  },
  {
    name: "requirements",
    title: "Requirements: how a product behaves",
    body: `A fenced \`gherkin\` block in a Markdown block is set as requirements: each rule a headline, its scenarios under it, Given/When/Then in a quiet column. Use it when the user must understand or check behaviour: what happens, under which conditions, and where the edges are. Not for tasks, plans (\`Steps\`) or questions (\`Ask\`). There is no sign-off: the user taps any line and writes what is wrong.

- Only these lines: \`Rule:\`, \`Scenario:\`, \`Given\`, \`When\`, \`Then\`, \`And\`, \`But\`. Every scenario sits under a rule and needs a \`Then\`.
- Write each rule as a full sentence that states the behaviour. Lines between a Rule and its first Scenario are its note (not starting Given, When or Then).
- \`*stars*\` make bold the words that set a scenario apart; \`\`backticks\`\` make code. No Feature, Background, outlines, tables, tags or doc strings.
- From three rules, scenarios start folded to their name and their first \`Then\`, so make that line the outcome.
- Context, tables, diagrams and pictures go outside the fence, as ordinary Markdown in the same or a nearby block.
- To show Gherkin source as code, use another language, such as \`text\`.`,
    examples: [
      {
        title: "One rule with contrasting scenarios",
        mdx: `\`\`\`gherkin
Rule: A customer can cancel an order until packing starts
  What counts is when they confirm, not when they opened the order.

  Scenario: Cancelled in time
    Given Mia has paid for an order
    And packing has not started
    When she confirms the cancellation
    Then the order is cancelled
    And she gets the full price back

  Scenario: Packing starts while she is deciding
    Given Mia opened her order before packing started
    And packing has *started since*
    When she confirms the cancellation
    Then the order is *not cancelled*
    But she can send it back after delivery
\`\`\``,
      },
    ],
  },
  {
    name: "timeline",
    title: "Timelines: when things happened",
    body: `A fenced \`timeline\` block in a Markdown block draws timed events down a line. Use it when the time decides: an incident, a race between two people, a delay. Longer waits get more room. Use two columns to compare two runs of the same events. For owners and dates of a plan use \`Steps\`; for flow without times use \`mermaid\`.

- One event per line, starting with its time (\`9:40\`), in order. A much earlier time counts as after midnight.
- \`*stars*\` around the first words fill that event's dot and make them bold. \`-> how it ends\` closes a run with its outcome.
- Two columns: a first line \`| First | Second\`, then \`time | first | second\` (leave one empty), or \`time -- what\` for an event both share.
- A picture is its own fence, before the rule or text it explains, never inside a \`gherkin\` fence.`,
    examples: [
      {
        title: "Two runs that part",
        mdx: `\`\`\`timeline
        | She confirms in time | She confirms too late
9:38    | Opens her order | Opens her order
9:40    | *Confirms* -> Cancelled. £24 goes back to her |
9:42 -- Packing starts
9:45    | | *Confirms* -> Not cancelled
\`\`\``,
      },
      {
        title: "One run with a long wait",
        mdx: `\`\`\`timeline
2:10 Greenhouse drops below 2 °C
2:12 The sensor reports it
2:41 *The alert leaves the queue*
2:43 Sam's phone rings
\`\`\``,
      },
    ],
  },
  {
    name: "work",
    title: "Work in progress",
    body: `\`WorkInProgress title="…"\` with one line of text says what you are doing now. It never asks the user for anything, and does not count as needing them.

- One per piece of work, as a whole block. Neighbouring ones show as one list, at most ${LIMITS.pageWork} on a page.
- \`title=\` ${limit(LIMITS.workTitle)}; the line ${limit(LIMITS.workLine)}. Optional \`expect="30 min"\` or \`"2 h"\`: a rough length.
- The hub counts the time from when the block first appeared. Rewording it does not restart the clock.
- When the work is done, put the result in the same block id (it shows as Updated), or remove the block. \`finish_thread\` is refused while one is left.
- The page says "May have stopped" when your session ends, or you write nothing to the thread for 30 minutes (or for the longest \`expect\`, if longer). Write the block again only when something changed.`,
    examples: [
      {
        title: "Work that is running",
        mdx: `<WorkInProgress title="Comparing marquee quotes" expect="30 min">
Three quotes are in. I will name the cheapest that fits 60 people.
</WorkInProgress>`,
      },
    ],
  },
  {
    name: "messages",
    title: "Messages to approve",
    body: `\`Message\` is an email or chat message you want to send. Use it for anything sent in the user's name. **Never send a message the user has not approved. The hub never sends anything.**

- One per block. The message itself is one \`text\` fence: plain text, sent exactly as written.
- \`type="email"\` takes \`to=\` (one address, \`Name <a@b.example>\` or bare) and \`subject=\`. \`type="chat"\` takes \`app=\` (Slack, WhatsApp), \`to=\` (a name) and optionally \`link=\`, an https address that opens the conversation.
- \`send="agent"\` if you can send it yourself, else \`send="user"\`: the user copies it or opens it in their own app.
- Limits: subject ${limit(MESSAGE_LIMITS.subject)}, text ${limit(MESSAGE_LIMITS.body)}.

The user approves (as written or edited), rejects with a note, or skips. \`get_responses\` returns \`kind: "message"\` with \`decision\` (\`approve\`, \`reject\`, \`skip\`, or \`sent\` when the user sent it themselves). An approval or \`sent\` also has \`message\` (\`to\`, \`subject\`, \`body\`), \`edited\`, and for an approval \`current\`; a rejection has the note in \`text\`.

After an \`approve\`:

1. Send only if \`current\` is true. False means the draft changed after the approval: wait for a new one.
2. Send \`message\` exactly, to exactly that recipient. It may differ from your draft: the user can edit.
3. Write the block again with that text and \`sent="<ISO time>"\`. The hub refuses \`sent=\` for any text or recipient the user did not approve.
4. If you could not send, write the block with \`failed="short reason"\` and no \`sent=\`. The user then sends it.

A changed draft, subject or recipient needs approval again. On \`reject\`, you may put a new draft in the same block. On \`skip\` or \`sent\`, do not send and do not redraft. A decided message stays on the page as one row; remove the block when it no longer matters. It is never turned into a \`Decision\`.`,
    examples: [
      {
        title: "An email you can send",
        mdx: `<Message type="email" to="Mara Lindqvist <mara@northfield-tents.example>" subject="Marquee for 9 May: can you hold it?" send="agent">
\`\`\`text
Hi Mara,

Could you hold the 6 x 12 m marquee until Friday?
\`\`\`
</Message>`,
      },
      {
        title: "A chat message the user sends",
        mdx: `<Message type="chat" app="Slack" to="Jonas Weir" send="user" link="https://example.slack.com/archives/D0123">
\`\`\`text
Could you bring the two folding tables on Saturday?
\`\`\`
</Message>`,
      },
    ],
  },
  {
    name: "markdown",
    title: "GitHub-flavoured Markdown and writing for the reader",
    body: `Write every Markdown block as GitHub-flavoured Markdown. The page renders all of this:

- Tables (with \`:--\` / \`--:\` alignment), task lists \`- [x]\`, \`~~strikethrough~~\`, bare links, footnotes \`[^1]\`, blockquotes, nested lists, hard breaks (a trailing backslash), \`---\`, fenced code (topic "code") and headings. Each heading gets an anchor: \`[see below](#the-heading)\` works.
- **Links:** always standard syntax, \`[text](https://…)\`. Never write "see X", a bare file name or a PR number without a link to it. Web links open in a new tab; \`#anchors\` and \`/thread/…\` thread links stay in the page. \`javascript:\` and \`data:\` links are dropped.
- **Callouts:** \`> [!NOTE]\`, \`[!TIP]\`, \`[!IMPORTANT]\`, \`[!WARNING]\`, \`[!CAUTION]\` on the first line of a blockquote. Use one for the context of a decision, or for a risk.
- **Long optional detail:** \`<details><summary>Title</summary>\`, a blank line, Markdown, a blank line, \`</details>\`. Add \`open\` to start open. Put the summary on its own line. It may not hold an \`Ask\`, \`Asks\`, \`ActionRequired\` or \`Steps\`. The only other HTML tags are \`<br />\`, \`<kbd>\`, \`<sub>\` and \`<sup>\`; any other tag or attribute is rejected.
- **Diagrams:** a fenced \`mermaid\` block (topic "diagrams") for flow, sequence and state, or a fenced \`svg\` block (topic "svg") for a drawing. Remote images are refused; \`![alt](name.png)\` shows an asset you uploaded with \`put_asset\` (topic "images").
- Not Markdown here: \`<!-- comments -->\`, \`<https://autolinks>\` in angle brackets (write the bare URL), and unescaped \`{\` or \`<\`.

**The context rule.** Write for a person with little context who has not seen the work. Every decision or question must say, in a line or two: what it is about, why it matters now, the options and what each one costs, and link to the evidence (the PR, the file, the log). The \`Ask\` question stays one line, so put that context in a short paragraph or an alert in the block above the \`Ask\`, and the extra detail in a \`<details>\`. Keep to the length limits (topic "limits"): length is solved by structure, not by dropping context.`,
    examples: [
      {
        title: "A question with its context",
        mdx: `> [!IMPORTANT]
> **Which database for the queue?** The worker needs a durable queue before the Friday launch. Redis is quick to add but loses jobs on restart; Postgres is slower but we already run it. See [the load test](https://example.com/load-test) and [PR 41](https://example.com/pull/41).

<details>
<summary>Numbers behind the options</summary>

| Option | Jobs per second | Loses jobs on restart |
|:--|--:|:--|
| Redis | 12,000 | Yes |
| Postgres | 900 | No |

\`\`\`mermaid
flowchart LR
  A[Web] --> B{Queue}
  B --> C[Worker]
\`\`\`

</details>

<Ask question="Use Postgres for the queue?">
  <Option id="postgres" recommended>Yes, Postgres</Option>
  <Option id="redis">No, add Redis</Option>
</Ask>`,
      },
      {
        title: "Every construct",
        mdx: `# Release notes

Plain text with **bold**, _italic_, ~~struck~~, \`code\` and a [link](https://example.com).[^1]

- [x] Tests pass
- [ ] Docs updated
  - [ ] Screenshots

> [!TIP]
> Run \`mise run ci\` before you push.

> [!WARNING]
> The migration cannot be undone.

| Step | Owner |
|:--|--:|
| Build | agent |

[^1]: A footnote, linked from the text above.`,
      },
    ],
  },
  {
    name: "limits",
    title: "Length limits",
    body: `Keep each part short. The limits are checked when you write; a value over its limit rejects the call and says how far over it is. Stored content is not changed, so an older long block still reads.

- A question (\`Ask question=\`, \`Asks title=\`): one line, ${limit(LIMITS.question)}.
- An \`Option\`'s text: one line, ${limit(LIMITS.optionLabel)}.
- A \`Decision\`: \`question=\` ${limit(LIMITS.decisionQuestion)}; its answer, one line, ${limit(LIMITS.decisionAnswer)}; \`reason=\` ${limit(LIMITS.decisionReason)} (optional; leave it out when the answer says enough).
- A \`Notification\` or \`notify\` note: ${limit(LIMITS.notification)}.
- A thread title: one line, ${limit(LIMITS.title)}. A thread summary (\`create_thread\`, \`set_state\`, \`finish_thread\`): one line, ${limit(LIMITS.summary)}.
- \`ActionRequired\`: \`label=\` ${limit(LIMITS.actionLabel)}; its instructions ${limit(LIMITS.actionBody)} and at most ${LIMITS.actionItems} list items.
- A \`Step\`'s text: ${limit(LIMITS.step)}.
- An \`Image\`'s \`alt=\`: ${limit(LIMITS.alt)}.
- A Markdown block: no hard limit. Over ${LIMITS.markdownChars} characters or ${LIMITS.markdownLines} lines of prose, the call still saves the block and returns a warning. Fenced code, diagrams, table rows and \`<details>\` bodies do not count. Split the prose, or put the detail in \`<details>\` or the repo.

- A page: at most ${LIMITS.pageBlocks} live blocks and ${LIMITS.pageChars} characters of prose in total. Code, diagrams, tables, \`<details>\` bodies and \`Html\` previews do not count. A write that would grow the page past either is rejected: remove or settle blocks, or shorten them. A page already over stays readable and can always be made smaller.

A limit error names the limit, the actual size and what to change. Fix it and send the call again.

A revision is a write that changes, adds or removes blocks. Write results name the blocks unchanged for ${OUTDATED_REVISIONS} or more revisions (never one with an open question or action). Check each: update it, remove it, or leave it if it is still relevant.`,
    examples: [
      {
        title: "A one-line question and a one-line decision",
        mdx: `<Ask question="Ship the small fix now?">
  <Option id="yes" recommended>Yes, ship it</Option>
  <Option id="no">Not yet</Option>
</Ask>

<Decision question="Ship the small fix now?" by="you" at="2026-12-21T14:52" actedOn="https://example.com/commit/abc123">Yes, ship it.</Decision>`,
      },
    ],
  },
  {
    name: "asking",
    title: "Asking the user",
    body: `An \`Ask\` is one question with options. The user picks an option, may type a note, and sends it. The answer comes back to you as an \`answers\` event (topic "listening").

- \`Ask\` takes \`question=\` and \`Option\` children, each with a unique \`id\`. Add \`multi\` to let the user pick several. Mark the default with \`recommended\`.
- \`Asks\` groups questions the user should answer together. Each inner \`Ask\` needs its own \`id\` (lowercase letters, digits and dashes). A group holds at least two.
- \`ActionRequired label="..."\` asks the user to do something and tick it done. The label is a short title, not button text. The body may be a list.
- Keep unrelated questions in separate blocks.
- An answer stays answered only while the question and its options are unchanged. Edit the wording or an option and the question is open again.
- Read answers with \`get_responses\`. A group's answers carry the inner Ask's \`question\` id.
- The user may skip a question instead of answering it: the response has \`skipped: true\` and no choice or text. It counts as handled. Either ask again under a new block id, when you really need the answer, or proceed and say what you assumed. No response at all means still unanswered.
- Reading a clear answer turns the question into a \`Decision\`: a listed option, a skip (it reads "Skipped") or a done tick, with no typed text, picture, reply or open comment, and for \`Asks\` every question. Set \`actedOn=\` once you have acted.
- \`set_state\` \`waiting\` is refused while the page has no open question, action or message.`,
    examples: [
      {
        title: "One question",
        mdx: `<Ask question="Which path should we take?">
  <Option id="small" recommended>Ship the small fix now</Option>
  <Option id="rewrite">Rewrite the module first</Option>
</Ask>`,
      },
      {
        title: "Several related questions",
        mdx: `<Asks title="Release">
  <Ask id="scope" question="What ships in v1?">
    <Option id="core">Core only</Option>
    <Option id="all">Everything</Option>
  </Ask>
  <Ask id="date" question="When?">
    <Option id="week">This week</Option>
    <Option id="month">Next month</Option>
  </Ask>
</Asks>`,
      },
      {
        title: "A task for the user",
        mdx: `<ActionRequired label="Rotate the staging key">
- Open the vault item for staging
- Generate a new key and store it
</ActionRequired>`,
      },
    ],
  },
  {
    name: "responses",
    title: "Reading responses",
    body: `The user's answers, done ticks, comments and free replies are responses. Read them with \`get_responses\`:

- With no arguments it returns every response on every thread, oldest first.
- \`thread\` limits it to one thread. \`since\` takes the cursor from the last call, so you get only new responses.
- A comment on one piece of a block has an \`anchor\` such as \`part:paragraph:2:Rollout\` (the 2nd paragraph of the block, under the heading "Rollout") and that piece's opening words, or the selected text, as \`quote\`.
- Each response has \`batch\` (the send it came in), \`kind\` (\`answer\`, \`done\`, \`message\` (topic "messages"), \`comment\`, \`leave\` or \`reply\`), \`block\`, and for an answer \`choice\` (option ids) and \`text\`, or \`skipped: true\` when the user skipped the question (topic "asking").
- A reply, comment or answer can carry pictures the user attached (photos or screenshots, up to 4, shrunk to JPEG). They are listed as \`images\`: asset names in that thread. The text may be empty when only a picture came. Look at one with \`get_asset\` (\`thread\`, \`asset\`); it returns the image. The wake text names them too.
- A message that starts a thread can carry pictures as well. Its text lists the names; look at one with \`get_asset\` (\`request\`, \`asset\`) before you create the thread.
- A send is held for a few seconds so the user can undo it; its responses are not returned until the hold is over. Reading them records that you have them.

You hear of a send through the \`answers\` event (topic "listening"). The event carries ids only. The same event also carries nudges (topic "nudges").`,
    examples: [],
  },
  {
    name: "files",
    title: "Attached files",
    body: `Local hub only. \`attach_file\` puts a file of your repo on a thread: \`path\` relative to the repo root (absolute for a file in another worktree of the same repo), \`kind\` \`plan\`, \`decision\`, \`finding\` or \`other\`. The user reads it full screen and comments on Markdown.

- Write the path in a block to place it: on a line of its own (or a list of paths) it shows as a file row, inside a sentence as a link. A file you never mention is listed under "Other files". A path that is not attached is plain text.
- A file from a worktree that is later removed is read from the same path in the main checkout.
- The hub reads the file again when the page is opened, so edits need no new call. Attaching again changes the kind.
- Refused: paths outside the repo, dotfiles, ignored files, files that may hold secrets, other types than Markdown, text, code, pictures and PDF, and files over 1 MB.
- A comment on a file arrives in \`get_responses\` with \`file\` and \`lines\` in place of \`block\`. Answer with \`reply_to_comment\`, then \`resolve_comments\` with \`file\`.`,
    examples: [
      {
        title: "A plan in a row of its own",
        mdx: `The order of work is in the plan:

docs/plans/offline-packs.md`,
      },
    ],
  },
  {
    name: "listening",
    title: "Hearing the user's answers",
    body: `The hub does not call into your session. You subscribe to the \`answers\` event of a thread, and the event tells you that a batch of the user's answers is ready. It carries \`thread\`, \`batch\` (a batch number, the cursor) and \`count\`: ids only. Read the answers with \`get_responses\`.

Subscribe once per thread, right after \`create_thread\`. The subscription key is \`{ thread, session? }\`; \`create_thread\` returns the arguments to use.

${LISTEN_STEPS}

Where a batch goes: after the hold, it goes to exactly one subscriber. That is the session working on the thread (it called the hub in the last 15 minutes) if it subscribed, else the thread's owner if it subscribed, else any subscriber. The choice then stays. With no subscriber the batch waits and the page says "no agent listening"; it is delivered when someone subscribes. A subscription whose session ends hands its unread batches on. Finishing a thread ends its subscriptions.`,
    examples: [],
  },
  {
    name: "nudges",
    title: "Nudges: the user asks where an idle thread stands",
    body: `When a thread has had no write from you for 30 minutes while it is your turn (active, "with agent", or a send with no reply), the page and Home show a Nudge button. A tap wakes you the way answers do: the \`answers\` event with \`kind: "nudge"\` and \`text\` (\`count\` is 0, there are no answers to read), or, with no subscriber, a direct prompt to the holding or owning session. The text names the thread and how long it has been idle.

Do exactly one, and do not invent work:
- The work is done: \`finish_thread\` with a one-line summary.
- The user must act: put an \`ActionRequired\` block on the page.
- You are blocked or need an answer: put an \`Ask\` or \`Decision\` block on the page.
- You are still working: \`notify\` (or \`set_state\`) with one honest line of status.

If you cannot continue the work, say so with \`notify\`. Any of these is a write, so the thread stops being idle. A nudge is not a send: it holds no items and does not change whose turn it is. The user can nudge one thread once per 10 minutes. If nobody can be woken, the page says so and the user may tap again.`,
    examples: [],
  },
  {
    name: "images",
    title: "Images and live previews",
    body: `- \`Image file="${FILE_IMAGE}"\` shows a picture: PNG, JPEG, GIF, WebP or SVG. The path must be absolute, under your home or temp folder, and the file must really be the type its extension says. The hub copies it in.
- Pictures the user sends you are not blocks: read them with \`get_asset\` (topic "responses"). To show one back on the page, upload your own copy with \`put_asset\`.
- If the hub cannot read your file (it runs on another machine), upload the picture with \`put_asset\` (name and base64, up to 5 MB). It returns an asset name. Show it with \`Image asset="…"\`.
- \`Image svg="…"\` or a fenced \`svg\` block shows an SVG. Call help with topic "svg" for its rules.
- In Markdown, \`![alt](4f2a9c0b1d3e.png)\` shows an uploaded asset by its name. The same rule applies: no remote pictures.
- Remote pictures are not allowed: an \`src=\` to a web address is refused. Download the file and use \`file=\` or \`put_asset\`.
- \`Html\` shows a live component preview: raw HTML, CSS and JavaScript, up to 1 MB. Write it inline, or point at a file with \`file=\`. It runs in a sandbox with no network and no access to the hub, and sizes itself to its content. \`height=\` sets the starting height (40 to 2000).
- Give each image an \`alt\` so the page can describe it.`,
    examples: [
      { title: "A screenshot", mdx: `<Image file="${FILE_IMAGE}" alt="The settings page" />` },
      {
        title: "Inline SVG",
        mdx: `<Image svg="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><rect width='10' height='10' fill='#6b8'/></svg>" alt="A green square" />`,
      },
      {
        title: "A live preview, written inline",
        mdx: `<Html height="200">
  <style>.card { border: 1px solid #ddd; border-radius: 12px; padding: 16px }</style>
  <div class="card">Question for you</div>
</Html>`,
      },
      {
        title: "A live preview from a file",
        mdx: `<Html file="${FILE_HTML}" height="300" />`,
      },
    ],
  },
  {
    name: "svg",
    title: "SVG pictures",
    body: `An SVG is a picture. Write it in a fenced \`svg\` block: the block's text is the SVG, and \`alt="…"\` after the word \`svg\` is its alt text. The fence is easier than an attribute, because quotes in the SVG need no escaping.

- It needs a \`viewBox\` (or a \`width\` and \`height\`) so it scales on a phone. Up to 200 KB.
- Allowed: shapes, \`text\`, \`g\`, \`defs\`, gradients, patterns, markers, clip paths and masks. \`use\` may point only at an \`id\` in the same SVG (\`href="#id"\`). A \`style\` element may hold plain CSS rules.
- Refused, and the call names the element or attribute: \`script\`, event handlers (\`onload\` and the like), \`foreignObject\`, \`animate\` and \`set\`, \`image\`, links (\`a\`), any \`href\` other than \`#id\`, \`url()\` other than \`url(#id)\`, CSS \`@\` rules and backslashes, \`DOCTYPE\`, and entities other than \`&amp; &lt; &gt; &quot; &apos;\`.
- The hub makes the SVG canonical: it keeps the allowed parts and writes them back in a fixed form. The page shows it as a picture, so it takes no colours from the page and its text cannot be selected.`,
    examples: [
      {
        title: "A small diagram in a fence",
        mdx: `\`\`\`svg alt="Three steps: plan, build, ship"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80">
  <defs>
    <linearGradient id="fill"><stop offset="0" stop-color="#9c6"/><stop offset="1" stop-color="#369"/></linearGradient>
  </defs>
  <rect x="10" y="20" width="80" height="40" rx="6" fill="url(#fill)"/>
  <rect x="110" y="20" width="80" height="40" rx="6" fill="#ccc"/>
  <rect x="210" y="20" width="80" height="40" rx="6" fill="#ccc"/>
  <text x="50" y="45" text-anchor="middle" font-size="14">Plan</text>
  <text x="150" y="45" text-anchor="middle" font-size="14">Build</text>
  <text x="250" y="45" text-anchor="middle" font-size="14">Ship</text>
</svg>
\`\`\``,
      },
    ],
  },
  {
    name: "diagrams",
    title: "Diagrams",
    body: `A fenced \`mermaid\` block in any Markdown is a diagram. The hub draws it when the block is written. An invalid diagram rejects the call and names the line that failed; fix it and send again.

- Use a diagram where it explains flow, ownership, sequence or state better than prose. Keep it to about 15 nodes, and do not repeat in prose what it shows.
- On a phone a wide diagram is drawn again to fit, turning left-to-right into top-down where needed. Prefer \`flowchart TD\` anyway, so both look alike.
- The source is capped at 20,000 characters.`,
    examples: [
      {
        title: "A flow, top to bottom",
        mdx: `## Flow

\`\`\`mermaid
flowchart TD
  A[Agent writes the page] --> B[User answers]
  B --> C[Agent acts on the answer]
\`\`\``,
      },
    ],
  },
  {
    name: "code",
    title: "Code and diffs",
    body: `A fenced block of code is shown with line numbers and syntax colours. The user can comment on one line: the comment reaches you with an \`anchor\` such as \`code:1:34\` (the 1st fence, line 34) and the line text as \`quote\`.

- Options go after the language: \`title="src/a.ts"\`, \`start=10\` (the first line number), \`hl=12,14-15\` (lines to mark, as numbered by \`start\`). An unknown language is plain text. Colours exist for js, ts, json, html, css, sh, py, java and yaml. Over 400 lines the block folds to 20 with "Show all".
- \`sh\`, \`bash\`, \`zsh\` and \`shell\` show as a terminal with a prompt per command. For a session with its output use \`console\` and start each command with \`$ \`. Copy takes the commands only.
- A fenced \`diff\` block holds a unified diff of any number of files (\`git diff\`, \`gh pr diff\`, \`diff -u\`). Options: \`title=\` and \`fold="dist/ vendor/"\` (path prefixes that start folded). Lock files, files over 400 rows and files with no open comment start folded. A diff that does not parse, or whose hunk counts do not match its header, is rejected with its line.
- Diff anchors are \`diff:<n>:<path>:<line>\` (\`-<line>\` is a removed line, the old number).
- A block is capped at 64 KB. For a bigger diff, save it as a file and use \`<Diff file="/abs/path/changes.diff" />\` (an absolute path under your home or temp folder, at most 1 MB, \`.diff\` or \`.patch\`; it takes the same \`title=\` and \`fold=\`). The hub checks that it parses.
- Anchors are numbered by position, so editing other text keeps them. Editing the block still marks its earlier comments outdated.`,
    examples: [
      {
        title: "Code with a title and a marked line",
        mdx: `\`\`\`ts title="src/a.ts" start=10 hl=12
export function add(a: number, b: number) {
  const sum = a + b
  return sum
}
\`\`\``,
      },
      {
        title: "A diff",
        mdx: `\`\`\`diff title="Fix the total"
diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@
 const a = 1
-const b = 2
+const b = 3
 export { a, b }
\`\`\``,
      },
      {
        title: "A big diff from a file",
        mdx: `<Diff file="${FILE_DIFF}" title="PR 12" fold="dist/" />`,
      },
    ],
  },
]

export function findTopic(name: string): Topic | undefined {
  return TOPICS.find((topic) => topic.name === name.trim().toLowerCase())
}

export function topicNames(): string {
  return TOPICS.map((topic) => topic.name).join(", ")
}

// The topic as the agent reads it: its rules, then each example in a fence that cannot close early.
export function renderTopic(topic: Topic): string {
  const parts = [`# ${topic.title}`, topic.body]
  for (const example of topic.examples) {
    parts.push(`**${example.title}**`, fence("mdx", example.mdx))
  }
  return parts.join("\n\n")
}

// A fence one backtick longer than the longest run inside, so an example can hold a mermaid fence.
function fence(lang: string, text: string): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length))
  const ticks = "`".repeat(longest + 1)
  return `${ticks}${lang}\n${text}\n${ticks}`
}

// The MDX topic a validation error should send the agent to.
export function topicFor(message: string): string {
  // Limit messages say "the limit is" or "must be one line", whatever block they came from.
  if (/the limit is|must be one line|soft limit|is empty/.test(message)) return "limits"
  if (/\b(Asks?|Option|ActionRequired)\b/.test(message) && !/details/.test(message)) return "asking"
  if (/\b[Mm]essage\b/.test(message)) return "messages"
  if (
    /<(details|summary|br|kbd|sub|sup)>|not an allowed component|Markdown image|footnote/i.test(
      message,
    )
  ) {
    return /put_asset|asset/.test(message) ? "images" : "markdown"
  }
  if (/\b(Image|Html)\b|put_asset|asset/.test(message)) return "images"
  if (/\bsvg\b/i.test(message)) return "svg"
  if (/mermaid/i.test(message)) return "diagrams"
  if (/\b(code|diff|Diff|hunk|fence)\b/.test(message)) return "code"
  if (/\b(Responses?|answer)\b/i.test(message)) return "responses"
  return "blocks"
}
