# Plan: one badge for every server

- `packages/core/src/server-names.ts`: the default name, numbering, 24-character limit, sign and
  when the sign stands alone. The saved list holds only a name the user gave.
- `apps/ios/src/ui/ServerBadge.tsx`: the one component, used by cards, the thread's bar, filter,
  settings, new thread, the session picker, Activity and the offline and signed-out banners.
- A name field on the server's settings page replaces the system prompt.
- Notifications are registered with the shown name, so a rename re-titles them.
- No new native dependency.
