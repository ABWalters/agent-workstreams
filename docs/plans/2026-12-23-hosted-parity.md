# Hosted parity (stage 2)

Goal: the hosted hub serves the full viewer with pages and blocks, sharing the local hub's code.
Each step is one small PR, stacked on the one before, deployable on its own.

- [x] 1. Pages: `packages/pages` holds block checking and views; hosted `put_blocks`, `get_page`
      and `GET /api/workstreams/:id`.
- [x] 2. Viewer, read only: build the Solid viewer into Worker static assets behind the owner's
      session; add `GET /api/home`. Removes the plain reply page.
- [ ] 3. Answering: batches with answers, comments and steps (the local batch rules move to
      `packages/pages`), so questions close and agents read them.
- [ ] 4. Live and read state: a change stream (WebSocket with hibernation, so an idle page costs
      nothing), read marks and change marks.
- [ ] 5. The rest of the agent tools: `put_block`, `remove_block`, `move_block`, `set_state`,
      `finish_workstream`, `notify`, `resolve_comments`, `help`; earlier versions.
- [ ] 6. Pictures and `<Html>`: small files in the Durable Object. Larger ones need R2, a new
      resource the owner must approve.
- [ ] 7. Shelf (snooze, archive), nudge, leases, push and dictation.

Not planned: waking OpenCode sessions directly. Hosted agents hear through `answers` or a webhook.
