---

name: listening
title: Hearing the user's answers
shown: help topic "listening"
---

## Rules

The server does not call into your session. You subscribe to the `answers` event of a thread, and the event tells you that a batch of the user's answers is ready. It carries `thread`, `batch` (a batch number, the cursor) and `count`: ids only. Read the answers with `get_responses`.

Subscribe once per thread, right after `create_thread`. The subscription key is `{ thread, session? }`; `create_thread` returns the arguments to use.

{{listenSteps}}

Where a batch goes: after the hold, it goes to exactly one subscriber. That is the session working on the thread (it called the server in the last 15 minutes) if it subscribed, else the thread's owner if it subscribed, else any subscriber. The choice then stays. With no subscriber the batch waits and the page says "no agent listening"; it is delivered when someone subscribes. A subscription whose session ends hands its unread batches on. Finishing a thread ends its subscriptions.
