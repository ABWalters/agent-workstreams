---

name: reply_to_comment
title: Reply to a comment
description: "The reply_to_comment tool: its description and parameters, as an agent sees them. Load it before you change that tool."
---

## Description

Answer the user inside one comment, where they will read it under the block. `comment` is the id of the comment's first message: the `id` of the comment in get_responses, or its `replyTo` when that is set. Then resolve_comments once it is addressed.

## Parameters

### thread

Thread id, for example billing-service.

### comment

The id of the comment's first message.

### text

Plain text, up to 2000 characters.
