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

- **Replaces:** "hub" (in text that users and agents read; code keeps its names).
- **Related:** [Session](#session).

## Lifecycle

### State

The thread's state: `active`, `waiting`, `blocked` or `finished`. An agent sets it with `set_state` or `finish_thread`. The state sets the thread's place in the bar.

- **Is not:** [Turn](#turn), whose move it is. A thread can be `waiting` and still be the user's turn.
- **Related:** [Turn](#turn), [Finish summary](#finish-summary).

### Finish summary

The card at the top of a finished thread's page: the one-line summary from `finish_thread` and how long the work took. Code name: the `Finished` block, which only `finish_thread` sets.

- **Is not:** [State](#state). "Finished" is the state; the finish summary is the card that shows it.
- **Replaces:** "Finished card" (docs).
- **Related:** [State](#state).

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
- **Related:** [Status line](#status-line), [State](#state).

### Status line

The latest note, shown under a thread's title.

- **Is not:** [State](#state). The status line shows text from a note.
- **Related:** [Note](#note), [State](#state).

### Steps

A `Steps` block: a plan of tasks, one `Step` line each, with an optional `who` and `when`. The user can leave a step out. A plan never counts as needing the user.

- **Is not:** [Milestone](#milestone), an outcome. A step is a task.
- **Related:** [Milestone](#milestone), [Work in progress](#work-in-progress).

### Goal

The outcome a thread is for: an optional field on the thread, written by the agent. Without one, the title states it.

- **Is not:** [Milestone](#milestone), a step toward the goal.
- **Related:** [Milestone](#milestone), [Thread](#thread).

### Milestone

An outcome on the way to a thread's goal: ahead, under way or reached. The agent edits milestones, and moves them with a [note](#note). Finishing a thread reaches none.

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

## Responses

### Response

Anything the user sends back to an agent: an answer to an Ask, a step left out, a comment, a message decision or a reply. The server keeps each one until the agent reads it with `get_responses`.

- **Is not:** [Reply](#reply), which is one kind of response.
- **Related:** [Reply](#reply), [Comment](#comment), [Ask](#ask).

### Reply

A typed message the user sends to the agent from the composer, with any pictures they add.

- **Is a:** [Response](#response).
- **Related:** [Response](#response), [Turn](#turn).

### Comment

A note the user attaches to a block, selected text or a code line. It is current, outdated or resolved.

- **Related:** [Block](#block), [Response](#response).
