## Things

### Thread

A status page for one goal, kept up to date by an agent. Its title names the goal.

- **Is not:** [Session](#session), the agent run that writes to the thread.
- **Related:** [Page](#page), [Session](#session).

### Page

The content of a thread: an ordered list of blocks, written as MDX.

- **Is not:** [Thread](#thread), which also has a title, state and turn.
- **Related:** [Block](#block), [Thread](#thread).

### Block

One piece of a page, with a lowercase id. Each kind is an MDX component such as `Ask` or `Steps`.

- **Replaces:** "component" (for the kinds of block).
- **Related:** [Ask](#ask), [Steps](#steps).

### Session

The agent run (an OpenCode session) that reads and writes a thread.

- **Is not:** [Thread](#thread). One session can write to several threads.
- **Related:** [Thread](#thread), [Turn](#turn).

### Server

The Threadwrangler service that stores threads, serves the apps and passes replies to agents. It runs in local mode (`src/`, Bun) or hosted mode (`apps/cloudflare/`, Workers).

- **Related:** [Session](#session).

## Lifecycle

### State

The thread's state: `active`, `waiting`, `blocked` or `finished`. An agent sets it with `set_state` or `finish_thread`.

- **Is not:** [Status block](#status-block), a label on the page. The state sets the thread's place in the bar.
- **Related:** [Status block](#status-block), [Turn](#turn).

### Turn

Whose move the thread is: the user's or the agent's. The bar shows it.

- **Is not:** [State](#state), which is what the agent reports. A thread can be `waiting` and still be the user's turn.
- **Related:** [State](#state).

### Nudge

A user's request to wake an idle agent. The server delivers it to the session.

- **Related:** [Session](#session), [Turn](#turn).

## Progress

### Work in progress

The `WorkInProgress` block: one line saying what the agent is doing now, with a timer. It never asks the user for anything.

- **Is not:** [Steps](#steps), the plan. Work in progress is the current act.
- **Related:** [Steps](#steps), [Note](#note).

### Note

A short line from the agent, in a `Notification` block or the `notify` tool. Up to the limit in `help/limits`.

- **Replaces:** "Notification" (the code name of the block, kept in code), "Note and status" (docs table).
- **Related:** [Status line](#status-line), [Status block](#status-block).

### Status block

The `Status` block: a state label on a page with one of the four state values.

- **Is not:** [State](#state), the thread's state. A status block shows a label; it does not move the thread in the bar.
- **Related:** [State](#state), [Status line](#status-line).

### Status line

(Being built.) The latest note, shown under a thread's title.

- **Is not:** [Status block](#status-block) or [State](#state). The status line shows text from a note.
- **Related:** [Note](#note), [Status block](#status-block).

### Steps

A `Steps` block: a plan of tasks, one `Step` line each, with an optional owner and time. The user can leave a step out. A plan never counts as needing the user.

- **Is not:** [Milestone](#milestone), an outcome. A step is a task.
- **Related:** [Milestone](#milestone), [Work in progress](#work-in-progress).

### Goal

The outcome a thread is for (planned as a field: optional, set on the thread). Until that field exists, the title states it.

- **Is not:** [Milestone](#milestone), a step toward the goal.
- **Related:** [Milestone](#milestone), [Thread](#thread).

### Milestone

(Planned, not built.) An outcome on the way to a thread's goal. The agent edits milestones.

- **Is not:** [Steps](#steps), which are tasks.
- **Related:** [Steps](#steps), [Goal](#goal).

## Asking the user

### Ask

An `Ask` block: one question with options, one marked as recommended. The user picks an option, types a note or skips.

- **Replaces:** "Question" (docs table).
- **Related:** [Asks](#asks), [Decision](#decision).

### Asks

An `Asks` block: a group of related `Ask` questions, answered one at a time.

- **Replaces:** "Question group" (docs table).
- **Related:** [Ask](#ask).

### Action for you

The `ActionRequired` block: a task only the user can do. They mark it done.

- **Replaces:** "Action for you" (docs table, as the block's name).
- **Related:** [Ask](#ask), [Steps](#steps).

### Decision

The `Decision` block: a settled question, who settled it and why. It stays until the agent's next page change.

- **Is not:** a decision record in `docs/decisions/`, which is a long-term repo document.
- **Related:** [Ask](#ask).

### Message

The `Message` block: an email or chat message the agent wants to send in the user's name. The server never sends it. Approval lets the agent send exactly that text.

- **Related:** [Ask](#ask).

### Comment

A note the user attaches to a block, selected text or a code line. It is current, outdated or resolved.

- **Related:** [Block](#block).
