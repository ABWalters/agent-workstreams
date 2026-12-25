---

name: listen-steps
title: How to subscribe to answers
description: "How to subscribe to the answers event in OpenCode and Claude Code. Load it when you create a thread or set up listening."
---

## Text

- OpenCode: create an automation with an event trigger that targets this session, for example tools.automation.create({ name: "Threadwrangler <thread>", trigger: { type: "event", server: "<this server's name>", event: "{{event}}", args: <arguments> }, action: { type: "prompt", prompt: "Threadwrangler: answers are ready on <thread>. Call get_responses with thread <thread>, act on them, then replace the block and call resolve_comments. If the event data has kind nudge, there are no answers: do what its text says." } }). The prompt wakes this session with the event.
- Claude Code (v2.1.345 or later, started with CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1, Code Mode off): call McpEvents with this server, event "{{event}}" and the same arguments. The user approves the subscription once. Claude Code stops waking you after 20 events with no message from the user.

## Why

The user's answers reach you as this event, with ids only. Read them with get_responses. Without a subscription they wait on the page.
