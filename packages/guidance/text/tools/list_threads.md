---

name: list_threads
title: List threads for cleanup
shown: tool description and parameter descriptions
---

## Description

List threads (not archived ones, unless state is "archived") with what cleanup needs: ageDays, waitingOnUser, waitingSince and waitingDays, lastUserActivityAt, openComments, needsYou, owner, holder and leaseActive (an agent called the server about it within the lease). Filter with state, olderThanDays or waitingOnUser. Call the thread-cleanup skill for how to use it.

## Parameters

### state

Only this state; archived lists the shelved.

### olderThanDays

Only those unchanged this many days.

### waitingOnUser

Only those that are, or are not, waiting.
