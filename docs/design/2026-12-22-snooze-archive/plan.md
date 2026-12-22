# Plan

1. `src/hub/shelf.ts` holds Snooze, Archive, Undo, the timers and the delayed word to the agent. The
   Hub calls it on agent writes and after block writes.
2. One route, `POST /api/workstreams/<id>/shelf`, behind the existing guards. Home lists shelved
   workstreams apart, as `away`.
3. New viewer files for the swipe card, the menu, the two lists and the page's ⋯.
