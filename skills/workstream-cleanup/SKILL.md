---

name: workstream-cleanup
description: "Check the state of Threadwrangler workstreams and clean them up: find finished-but-open, stale, abandoned, duplicate and long-waiting workstreams, then resolve, finish, rename or archive them with the user's agreement. Use when asked to tidy or audit workstreams, or when Home looks cluttered."
---

# Workstream cleanup

A cleanup run reads everything first, decides per workstream, asks the user once, then acts
in one pass. Another agent may be working on a workstream while you look, so you never take
its answers away and you never delete on your own judgment.

## 1. Read, without side effects

- `list_workstreams` returns each workstream with `ageDays`, `waitingOnUser`, `waitingDays`,
  `lastUserActivityAt`, `openComments`, `needsYou`, `owner`, `holder` and `leaseActive`.
  Narrow it with `state`, `olderThanDays` or `waitingOnUser`.
- To look at a page or its responses, pass `peek: true` to `get_page` or `get_responses`.
  A plain read renews your lease on the workstream, which takes answer routing away from the
  agent working on it. `peek` does not.
- Read nothing else yet. Do not write while you read.

## 2. Classify

Skip any workstream with `leaseActive: true`: an agent is working on it. Note it and move on.

| Kind                | Test                                                                             | Usual action                                          |
| ------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Finished but open   | The work is done (page or summary says so) and state is not `finished`           | `finish_workstream` with an outcome line              |
| Unresolved comments | `openComments` above 0 on a page you can see is addressed                        | `resolve_comments`                                    |
| Stale               | `ageDays` 14 or more, nothing owed to the user, no open Ask                      | ask: finish or archive                                |
| Abandoned           | Stale, and the lease has been dead for days and the owner has no recent activity | ask: archive                                          |
| Duplicate           | Same topic or title as another; the other is newer or fuller                     | `rename_workstream` one, or ask to archive it         |
| Waiting too long    | `waitingOnUser` with `waitingDays` 7 or more                                     | do not change it; tell the user it is waiting on them |
| Badly named         | Title says "Fix bug" or the summary is blank or wrong                            | `rename_workstream`                                   |

Thresholds are defaults. Use the user's if they gave one. When a case does not fit a row, ask.

## 3. Act on the safe cases

These are reversible or low risk. Do them without asking:

- `rename_workstream` for a clear title or summary fix.
- `resolve_comments` where the comment is already addressed on the page.
- `finish_workstream` where the page itself says the work is complete.

## 4. Ask before anything that hides or removes

Archiving hides a workstream from Home. It keeps every block and answer, and
`unarchive_workstream` brings it back. Deleting cannot be undone.

Put one `Asks` block on a workstream made for the cleanup (reuse a "Workstream cleanup" one).
One inner `Ask` per candidate, named in plain words with its age and a recommendation.

```mdx
<Asks title="Workstream cleanup">
  <Ask id="billing-rate-limits" question="Billing: rate limits. No change for 21 days, nothing owed. Archive it?">
    <Option id="archive" recommended>Archive</Option>
    <Option id="keep">Keep it open</Option>
  </Ask>
  <Ask id="old-spike" question="Old spike. Already archived for 40 days. Delete it for good?">
    <Option id="keep" recommended>Keep it archived</Option>
    <Option id="delete">Delete it</Option>
  </Ask>
</Asks>
```

Each question follows the context rule: a candidate's question is one line, and what the user
needs to decide (its title as a link `[Billing: rate limits](url)`, its last activity, what
archiving does) goes in a short GitHub-flavoured paragraph or `> [!NOTE]` above the `Asks`, with
the per-workstream detail in a `<details>`. Link every workstream you name with its page URL,
and never write "see X" with no link. `help` topic `markdown` has the syntax.

Give the user the page URL. Continue with independent work. Do not archive on a guess.

## 5. Archive and delete

- `archive_workstream` needs a one-line `reason`. It refuses while a lease is live; do not
  pass `force` unless the user said to.
- `delete_workstream` is permanent. Use it only when the user answered "delete" for that
  exact workstream in this run. It works only on an archived workstream, and `confirm` must
  repeat its id. Archive first, then delete in a separate call.
- Default to archive. Offer delete only for a workstream that is already archived, and
  recommend keeping it unless it is clearly junk (an empty test page).

## 6. Report

Write less here too: one line per item, no recap of earlier rounds. When you settle a cleanup
question, replace its `Ask` with a one-line `Decision` and delete the debate. The hub rejects
a value over its length limit; the numbers are in `help` topic `limits`.

End with what you changed, what you left for the user, and what you skipped because a
session was working on it. Give counts and ids, not a retelling of each page.
