---

name: get_responses
title: Read responses
description: "The get_responses tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Read the user's answers, done clicks, message approvals and comments, oldest first. Pass since = the last cursor to get only new ones; call help with topic "responses" for the fields. {{routing}} {{peek}}

## Parameters

### thread

Limit to one thread.

### since

Cursor from a previous call.

### peek

Read without renewing the lease.
