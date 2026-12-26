# Reply bar: one row, tools on use

One row in the native app and in the web viewer. At rest it is "Reply…" and the action. When the
field has focus, or something is in progress, the plus (picture) slides in at the left and the mic
beside the action. The row grows only when the text needs more lines. While questions are left, their count holds the plus's place at rest, so
**Answer** has no badge. It follows
[the one-row design](../2026-12-26-reply-bar-voice/README.md); the rule is `composerExpanded` in
`packages/core/src/reply-bar.ts`.

## Screenshots

Invented thread on a local server. None are device captures.

- `shots/before-*` is the web viewer on `main`, which still had two rows.
- `shots/after-*` is the web viewer with this change. `phone` is 390 px wide, `desk` 1280 px.
- `shots/native-*` is the app's real bar components drawn on the web with `react-native-web`, at
  390 px, with stand-ins for icons, glass and animation.
