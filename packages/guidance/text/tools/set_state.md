---

name: set_state
title: Set a thread's state
description: "The set_state tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Set a thread to active, waiting (needs the user), or blocked. Use finish_thread to finish. A send from the user puts the thread with you until you write to it; open questions then show as waiting on them again.

## Parameters

### thread

Thread id, for example billing-service.

### summary

Replace the one-line summary, at most {{limit.summary}} characters.
