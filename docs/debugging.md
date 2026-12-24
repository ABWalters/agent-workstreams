# Debugging the local hub

## Explain a thread

```sh
pnpm threadwrangler explain <thread>          # the last 60 timeline lines
pnpm threadwrangler explain <thread> --all
```

It prints why the thread has its status, whether it would be nudged and why, and a timeline of
block writes, events, sends, wakes, agent replies and tool calls. It only reads the data root, so it
is safe while the hub runs. It prints ids, kinds and times, never page contents or user text.

Set the same `THREADWRANGLER_*` variables as the hub if it does not use the defaults. It cannot see
what only the running hub holds: live answer subscriptions and whether a session still runs.

## Tool-call log

The hub appends one line per MCP tool call to `<root>/tool-calls.jsonl`: time, session, tool,
thread, argument and result size, and whether it failed. Writes and errors also keep the first line
of the reply, with the caller's words removed; reads keep no text. At 1 MB the file moves to
`tool-calls.jsonl.1`, replacing the older one.

A call whose arguments fail the tool's schema is rejected before the tool runs and is not logged.
The hosted mode keeps no log.
