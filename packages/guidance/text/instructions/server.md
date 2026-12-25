---

name: server
title: Server instructions
shown: sent to the agent when it connects to the MCP server
max_chars: 900
---

## Text

Threadwrangler: pages the user follows and answers. Never leave a question, decision or request only in chat: put it on a thread.

Start a new thread when a request needs its own title, done, area, plan or decision, or starts with "also". Unsure? Split. Stay on a thread for its own goal.

Answers arrive as an "answers" event: subscribe when you open a thread (help topic "listening"), read with get_responses. Images: get_asset. Nudges: help "nudges".

Write GFM and enough to decide: help "markdown"; length limits: help "limits".

Skills: "threads" (skill://threads/SKILL.md) and "thread-cleanup" (skill://thread-cleanup/SKILL.md); else use the prompts of the same names. Syntax and MDX rules: help.

{{routing}}
