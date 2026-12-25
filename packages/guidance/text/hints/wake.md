---

name: wake
title: Wake prompt for a batch of answers
shown: the prompt that wakes a session with the user's responses
---

## Head

Threadwrangler: {{count}} {{responses}} on "{{title}}" ({{thread}}), batch {{batch}}.

## Pictures

Read a picture with get_asset(thread "{{thread}}", asset <name>).

## Read

Read the page with get_page("{{thread}}"); earlier replies come from get_responses (batch {{batch}}).

## Routes

### Subagent

This batch was routed to the working subagent, which holds this thread.

### Main

This batch was routed to the main chat: no active subagent.

### Fallback

This batch was routed to the main chat: the working subagent could not be woken.
