---

name: put_blocks
title: Write several blocks
description: "The put_blocks tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Create or replace several blocks at once, in order, with the same MDX rules as put_block (call help with topic "blocks"). All or nothing: one bad block rejects the whole call. With reset: true, the page is first archived (its blocks and comments move to Earlier version) and then becomes exactly these blocks. Prefer reset when most of the page is stale.

## Parameters

### thread

Thread id, for example billing-service.

### blocks

The blocks, in page order.

### blocks.id

Stable block id, for example progress or decision-c1.

### reset

Archive every current block first, so the page becomes exactly these.
