---

name: listening
title: Hearing the user's answers
description: "Subscribing to the answers event after create_thread, and which session gets a batch. Load it when you create a thread or set up listening."
group: Run a thread
tasks: "subscribe to answers"
---

## Rules

The server does not call into your session. You subscribe to a thread's `answers` event; it tells you a batch of answers is ready, with `thread`, `batch` (the cursor) and `count`. It carries ids only: read the answers with `get_responses`.

Subscribe once per thread, right after `create_thread`. The subscription key is `{ thread, session? }`; `create_thread` returns the arguments to use.

{{listenSteps}}

A batch goes to exactly one subscriber, after the hold: the session working on the thread (it called the server in the last 15 minutes) if it subscribed, else the thread's owner if it subscribed, else any subscriber. The choice then stays. With no subscriber the batch waits and the page says "no agent listening". A subscription whose session ends hands its unread batches on. Finishing a thread keeps its subscriptions: a reply from the user reopens it (state active, your turn), so do not delete the subscription when you finish.
