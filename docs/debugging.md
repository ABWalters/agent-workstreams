# Debugging the server

## Explain a thread

```sh
pnpm threadwrangler explain <thread>          # the last 60 timeline lines
pnpm threadwrangler explain <thread> --all
```

It prints why the thread has its status, whether it would be nudged and why, and a timeline of
block writes, events, sends, wakes, agent replies, tool calls and the delivery log. It only reads the data root, so it
is safe while the server runs. It prints ids, kinds and times, never page contents or user text.

Set the same `THREADWRANGLER_*` variables as the server if it does not use the defaults. It cannot see
what only the running server holds: whether a session still runs. Subscriptions show only as the delivery
log recorded them. `explain` reads the local server only; for the hosted one use its logs, below.

## Tool-call log

The server appends one line per MCP tool call to `<root>/tool-calls.jsonl`: time, session, tool,
thread, argument and result size, and whether it failed. Writes and errors also keep the first line
of the reply, with the caller's words removed; reads keep no text. At 1 MB the file moves to
`tool-calls.jsonl.1`, replacing the older one.

A call whose arguments fail the tool's schema is rejected before the tool runs and is not logged.
The hosted mode logs only that a tool failed (`event: "error"`, `where: "tool"`).

## Delivery log

Both modes write one line per step ([`log.ts`](../packages/rules/src/log.ts)):

| `event`                                       | Means                                           |
| :-------------------------------------------- | :---------------------------------------------- |
| `send_stored`, `undone`                       | a send or nudge was stored, or taken back       |
| `routed`                                      | delivered by `route`: `event`, `wake`, `pickup` |
| `not_delivered`                               | waiting, with a `reason`                        |
| `read`, `answered`                            | the agent read it, then wrote to the thread     |
| `subscribed`, `unsubscribed`, `listener_lost` | an `answers` subscription began or ended        |
| `events_error`, `error`                       | what failed (`where`), and the kind of error    |
| `streams_closed`                              | hosted: a replaced instance ended its streams   |

A line holds ids, times and these codes. It never holds page contents, what you wrote, emails,
tokens or error messages. A thread id is made from its title, so a title's words do appear.

The local server writes `<root>/delivery.jsonl`, rotated like the tool-call log, and prints an error
with its message to its own output.

## Hosted logs

In the Cloudflare dashboard: **Workers & Pages** → the Worker → **Observability**. Filter on a
field, for example `thread` or `event`. `cf observability tail --worker <name>` follows them live.

- Cloudflare keeps them at most **7 days**.
- They are **not held in the EU** by the server's `jurisdiction` setting. Without a Customer Metadata
  Boundary on the account, Cloudflare may store them anywhere.
- Each request also has its own line: method, URL path, status, timing, request headers and
  Cloudflare's `cf` data. That includes the caller's IP address, user agent and rough location, and
  thread ids in paths. Query strings are cut (`redact_query_string`), so OAuth codes are not kept.
  Cloudflare masks `cookie`, `authorization` and token-like header values. Bodies are not logged.
- After the first deploy, open one request line of `/api/auth/oauth2/authorize` and check that its
  URL has no query string.
