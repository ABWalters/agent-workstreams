# Hosted parity (stage 2)

Goal: the hosted hub does what the local one does, so the iOS app and remote OpenCode servers can
switch to it. Both run the same rules: the local `Hub` class lives in `packages/rules`, and each
mode gives it storage, a waker and a transport.

## Gaps (from the code, before phase 1)

| Area        | Hosted today              | Missing                                                    |
| :---------- | :------------------------ | :--------------------------------------------------------- |
| Viewer API  | home, page, create, reply | answers, comments, undo, retry, reads, shelf, nudge        |
| Agent tools | 5                         | 11 (`help`, `put_block`, `finish_workstream`, cleanup ...) |
| Events      | `answers`                 | nudges; live `/events` for the viewer                      |
| Clients     | browser session           | iOS sign-in                                                |
| Extras      | none                      | push, settings, voice, pictures, Start a workstream        |

## Phase 1: answer and follow along (stacked PRs on #35)

- [x] 1. Move the hub rules to `packages/rules` behind `HubStore`. No behaviour change.
- [x] 2. Run that hub on the Durable Object: answers, comments, hold and undo, retry, read marks,
      snooze, archive and nudge through a shared viewer API; live updates on `/events`.
- [x] 3. Every agent tool through the shared MCP server, and the `answers` event over it.

## Later

- Phase 2: the iOS app signs in to a hosted hub ([plan](2026-12-25-ios-hosted-signin.md)).
- Phase 3: push, settings, voice, pictures and `<Html>` (small files in the Durable Object; larger
  ones need R2, which the owner must approve), tidying.

Not planned: waking OpenCode sessions directly, so no Start a workstream. Hosted agents hear
through `answers` or a webhook.
