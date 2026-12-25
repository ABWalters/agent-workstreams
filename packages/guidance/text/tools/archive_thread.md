---

name: archive_thread
title: Archive a thread
shown: tool description and parameter descriptions
---

## Description

Shelve a thread: hidden from Home and from list_threads, everything kept. Reversible with unarchive_thread. Refuses while a session is working on it unless force is true. Ask the user first; the thread-cleanup skill says when.

## Parameters

### thread

Thread id, for example billing-service.

### reason

One line: why it is archived.

### force

Archive even though a lease is live.
