---

name: work
title: Work in progress
description: "The WorkInProgress block that shows what you are doing now, and how it ends. Load it before you start a long task on a thread."
---

## Rules

`WorkInProgress title="…"` with one line of text says what you are doing now. It never asks the user for anything, and does not count as needing them.

- One per piece of work, as a whole block. Neighbouring ones show as one list, at most {{limit.pageWork}} on a page.
- `title=` {{limit.workTitle}} characters; the line {{limit.workLine}} characters. Optional `expect="30 min"` or `"2 h"` gives a rough length.
- The server counts the time from when the block first appeared. Rewording it does not restart the clock.
- When the work is done, put the result in the same block id (it shows as Updated), or remove the block. `finish_thread` is refused while one is left.
- The page says "May have stopped" when your session ends, or you write nothing to the thread for 30 minutes (or the longest `expect`, if longer). Write the block again only when something changed.

## Examples

### Work that is running

```mdx
<WorkInProgress title="Comparing marquee quotes" expect="30 min">
Three quotes are in. I will name the cheapest that fits 60 people.
</WorkInProgress>
```
