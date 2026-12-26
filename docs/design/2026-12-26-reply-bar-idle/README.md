# Reply bar at rest

At rest the reply bar shows only the message field and its one action. The plus (picture) and the
mic come in when the field has focus, or while there is a draft, a picture, a recording or an error.
The same rule holds in the native app and in the web viewer; it is `composerExpanded` in
`packages/core/src/reply-bar.ts`.

## Screenshots

Made with the web viewer, on a local server with one invented thread. They are not device captures.

- `shots/before-*` is `main` before the change; `shots/after-*` is this change.
- `desk` is 1280 px wide, `phone` is 390 px wide.
- `rest` is the page with nothing focused; `focus` is the page after a tap in the field.

The native app's bar uses the same rule, but these shots do not show it.
