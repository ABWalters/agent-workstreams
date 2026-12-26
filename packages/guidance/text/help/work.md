---
name: work
title: Progress and plans
description: "WorkInProgress, Steps and Notification: showing what you are doing and a plan. Load it before you start a long task or report progress."
group: Run a thread
tasks: "report progress, plan steps, finish work"
covers: [WorkInProgress, Steps, Step, Notification]
---

## Rules

`WorkInProgress title="…"` with one line of text says what you are doing now. It never asks the user for anything, and does not count as needing them.

- One per piece of work, as a whole block. Neighbouring ones show as one list, at most {{limit.pageWork}} on a page.
- `title=` {{limit.workTitle}} characters; the line {{limit.workLine}} characters. Optional `expect="30 min"` or `"2 h"` gives a rough length.
- The server counts the time from when the block first appeared. Rewording it does not restart the clock.
- When the work is done, put the result in the same block id (it shows as Updated), or remove the block. `finish_thread` is refused while one is left.
- The page says "May have stopped" when your session ends, or you write nothing to the thread for 30 minutes (or the longest `expect`, if longer). Write the block again only when something changed.
- `Steps` with `Step` children: a plan, one line each, with an optional `who` and `when`. The user can trim it. A plan never counts as needing the user.
- `Notification`: a short note.
- The thread's state is set with `set_state` (`active`, `waiting` or `blocked`). It moves the thread in the bar. Do not write it on the page.
- For work of several steps, give the thread a `goal` and `milestones` (`create_thread` or `set_state`). Milestones are outcomes the user can tell apart; `Steps` is a plan of tasks they approve.
- Move them only with `notify`: `done` and `now` take numbers, and the same call says what changed. Finishing ticks nothing.
- When the goal is reached, `finish_thread` with a one-line summary. It sets the state to finished and shows a finish summary.

## Examples

### Work that is running

```mdx
<WorkInProgress title="Comparing marquee quotes" expect="30 min">
Three quotes are in. I will name the cheapest that fits 60 people.
</WorkInProgress>
```

### A plan the user can trim

```mdx
<Steps>
  <Step who="Agent" when="today">Swap the theme file to the new tokens</Step>
  <Step who="Agent" when="Friday">Update the screenshots</Step>
</Steps>
```

### A note

```mdx
<Notification>Waiting for the supplier to reply.</Notification>
```
