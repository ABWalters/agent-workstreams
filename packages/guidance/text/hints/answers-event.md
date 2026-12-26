---

name: answers-event
title: The answers event
description: "The answers event: the fields that say a batch of answers is ready. Load it when you handle that event."
---

## Arguments

### thread

The thread whose answers you want.

### session

Your own session id, when you have one: answers for you are routed by it.

## Payload

### batch

The batch number: the cursor.

### count

How many items the batch holds.

### kind

"nudge": the user asks for an update; see text.

### text

On a nudge: what to do. Follow it; read no answers. On answers: the reply reopened a finished thread.
