---

name: notify
title: Progress note
description: "The notify tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Append a short progress note to a thread, and move its milestones in the same call. The latest note is the status line on Home. Shows on the page, not in chat.

## Parameters

### thread

Thread id, for example billing-service.

### text

One short note, at most {{limit.notification}} characters.

### done

Numbers of the milestones reached, counting from 1.

### now

Numbers of all the milestones now under way; others under way go back to ahead. Omit to leave them.
