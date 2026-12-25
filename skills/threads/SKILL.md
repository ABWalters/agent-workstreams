---

name: threads
description: "Use a Threadwrangler thread to discuss open topics and work in flight with the user: when to open one, how to ask well, how to read answers and keep the page current. Use when work will outlive one message, when you need a decision the user can answer later, or when the user mentions a thread."
---

# Threads

A thread is a page the user follows and answers on, outside the chat. Use it so the user
does not have to scroll back through a conversation to find what is open. This skill is the
judgment. The `help` tool has the syntax and MDX rules, by topic (`blocks`, `markdown`,
`asking`, `responses`, `limits`).

## When to open one

Open a thread when there is a stream of work or an open topic that will outlive this
message: a feature in progress, a review, a decision that needs thinking, several questions at
once. Do not open one for a single quick answer, for a task you will finish in this turn, or
for a question the chat can settle now.

Start a new thread when any is true:

- the request needs its own title to make sense;
- it has a different "done" (it can finish while this thread stays open, or the reverse);
- it touches another product, repo or area;
- it starts with "also", "separately", "while we are at it" or "can we";
- you are about to add a new top-level heading;
- it needs its own design, plan, pull request or decision.

Stay on the thread for a question about, change to, or next step of the same goal. When you
split: create the thread, answer there, leave one line here linking it. Unsure? Split.

- **One thread per goal.** Call `list_threads` first and reuse a match. The title names the
  goal: "Billing service: rate limits" beats "Fix bug". Finish a thread when its goal is reached.
- **Rename on drift.** If the thread has changed a lot, rename it or start anew.
- **Keep the summary to one plain line,** such as "Waiting on the retry policy" (`set_state`).
- A message that starts "Please start a thread based on this message" carries a request id.
  Pass it as `request` to `create_thread`, so Home shows the new thread as the answer.
  If the message lists attached images, look at them with `get_asset` first.
- After `create_thread`, give the user the page URL it returns. They cannot answer without it.

## Writing the page

- Show work that takes more than a few minutes as `WorkInProgress` (`help` topic `work`), and
  replace it with the result in the same block. Never leave one running after you stop.
  The page shows the current state, not its history.
- Give each block a stable id (`progress`, `decision-retries`) and replace it in place. Do not
  append a new block for each update.
- Lead with what the user needs: what is done, what is open, what you need from them.
- When most of the page is stale, rewrite it with `put_blocks` and `reset: true`.
- When a block no longer applies, remove it. Do not leave a "Done" or "Superseded" stub.
- Use `notify` for a progress note that needs no reply, never for a question.
- When the user settles a question, replace its `Ask` with a one-line `Decision` and delete the
  debate. A `Decision` stays only until your next page write; do not send it again.
- A page has a soft size limit. Over it, a write is saved with a warning to check the page is up to date and on one topic. Topic `limits` has the numbers.
- When a write result names stale blocks, check each and remove what no longer matters.

## Write for a reader with no context

Assume the user is switching from other work and has not seen the chat or the code. A
decision they cannot understand in ten seconds is one they cannot make.

- **The context rule.** Write enough to decide with no other context: lead with the answer, then
  the situation (what happens now, with a real example), the options and their costs, a picture
  where it helps (diagram, table, or code or sample output), and evidence as a link with its point
  stated. Cut repetition, narration and hedging, not context or examples. Put long detail in a
  `<details>` fold. The `Ask` question stays one line; its context goes in the block above it.
- **Write GitHub-flavoured Markdown.** Tables for comparisons, task lists for checklists,
  `> [!NOTE]` / `[!TIP]` / `[!IMPORTANT]` / `[!WARNING]` / `[!CAUTION]` for callouts, a
  `mermaid` for a flow or state, `svg` for a drawing, `gherkin` for how a product behaves.
- **Link every reference** with `[text](url)`. Never write "see X", a file name or a PR
  number with no link. Syntax and rules: `help` topic `markdown`.

```mdx
> [!IMPORTANT]
> **Retry policy.** Payment calls time out about daily and a blind retry can charge twice.
> See [the incident log](https://example.com/incident) and [PR 41](https://example.com/pull/41).
```

## Never only in chat

A question, decision, proposal, blocker, merge or deploy request, credential or action request,
or next step must never live only in chat. Write it on a thread page first, then mention the
page URL in chat.

- Use an `Ask`, `Decision` or `ActionRequired` block, on an existing page or a new one.
- When you create a PR or ask to merge, put the PR list and the merge question on a thread.
- Keep the page current. Replace an answered question with a one-line `Decision`; it leaves the
  page at your next page write. When a PR or review changes, update its status. When the work is
  done, call `finish_thread`.

## Asking well

- **One question per block.** Put unrelated questions in separate blocks. Use `Asks` only for
  questions that must be answered together.
- **Recommend a default**, say why in the question, and mark it `recommended`.
- Give options that differ in a way the user cares about. Do not pad with a "Something else"
  option: every Ask already takes a typed answer.
- Use `ActionRequired` when the user must do something outside the page and tick it done.
- Draft any email or chat message as a `Message` (`help` topic `messages`).
- After you post a question, give the user its page URL in chat, then carry on. Do not wait.

```mdx
## Retry policy

Calls to the billing API time out about once a day. Retrying hides it, but a retry on a
payment can charge twice unless the call is idempotent.

<Ask question="How should the client retry?">
  <Option id="idempotent" recommended>Retry only calls that carry an idempotency key</Option>
  <Option id="none">Never retry; surface the error</Option>
</Ask>
```

## Reading answers

Subscribe to the thread's `answers` event when you open it (`help` topic `listening`). The
event says a batch of answers is ready. Then:

1. Call `get_responses` for the thread. Pass `since` with the last cursor to see only new items.
2. Act on the answer. A comment is a request to change the block it is on; treat it like one.
   Replies, comments and answers can carry images (`images` on the response, up to four). The
   text may be empty. Look at each with `get_asset` (`thread`, `asset`) before you act; the
   same goes for a request that starts a thread (`get_asset` with `request`).
3. Update the page. A response with `skipped: true` means the user chose not to answer: ask again
   under a new block id only if you still need it, else proceed and say what you assumed. When you
   read a clear answer (a listed option, a skip or a done tick, with no typed text or comment), the server turns that question into a `Decision`, which leaves the page at your next
   page write. Other answers stay for you to replace or remove.
4. Answer comments with `reply_to_comment`, then `resolve_comments` for the block once addressed. For a repo file: `attach_file` (help "files").

If the event has `kind: "nudge"`, the user is asking where an idle thread stands. There are no
answers to read. Do exactly one: `finish_thread` if the work is done; an `ActionRequired` block
if the user must act; an `Ask` or `Decision` if you are blocked; else `notify` or `set_state` with an
honest one-line status. Do not invent work (`help` topic `nudges`).

Answers go to one subscriber (see the routing line in the server instructions). If you stop
working on a stream, say so on the page.

```mdx
<Decision question="How should the client retry?" by="you" at="2026-12-21T14:52" reason="Avoids double charges" actedOn="https://example.com/commit/abc123">Retry only calls that carry an idempotency key.</Decision>
```

## States and finishing

- `active`: you are working. `waiting`: you need the user. `blocked`: you cannot proceed
  and the user can unblock you. The server refuses `waiting` unless the page has an open `Ask` or
  `ActionRequired`; either one already puts the turn with the user.
- When the work is done, call `finish_thread` with a one-line summary of the outcome.
  It draws the Finished card; write nothing for it.
- Do not archive or delete threads while working. Use the `thread-cleanup` skill for that.
