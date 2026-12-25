---

name: create_thread
title: Create a thread
shown: tool description and parameter descriptions
---

## Description

Create a thread owned by this session. Use a short title. Returns the page URL to give the user, and how to subscribe to the "answers" event that tells you when the user has answered.

## Parameters

### title

Short human title, one line, at most {{limit.title}} characters.

### id

Optional slug; generated from the title when omitted.

### summary

One line shown on Home, at most {{limit.summary}} characters.

### request

The request id from a "Please start a thread" message. Links the new thread to the user's message on Home.
