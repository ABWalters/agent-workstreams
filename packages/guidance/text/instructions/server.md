---

name: server
title: Server instructions
description: "The server instructions every agent gets on connect: the thread rules and where to find help. Load it before you change what agents are told first."
max_chars: 900
---

## Text

Threadwrangler: pages the user follows and answers. Never leave a question, decision or request only in chat: put it on a thread.

Start a new thread when a request needs its own title, done, area, plan or decision, or starts with "also". Unsure? Split.

Answers arrive as an "answers" event: subscribe when you open a thread, then read them with get_responses. Images: get_asset. Before you write, call help once with the topics for your task; its description maps tasks to topics.

Skills: "threads" (skill://threads/SKILL.md) and "thread-cleanup" (skill://thread-cleanup/SKILL.md); else use the prompts of the same names.

{{routing}}
