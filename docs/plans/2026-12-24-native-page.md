# Native page in the iOS app

Goal: the iOS app draws a workstream page with React Native views, from the `BlockView.tree` JSON
the hub already serves. The web viewer stays in Solid. The web view stays in the app, behind a
switch, until the native page is complete.

## Shape

- Pure page rules live in `packages/core` (and in `packages/contract` where the hub needs them
  too). Both clients call them, so a quote, an anchor or a Sent phase means the same everywhere.
- `packages/contract` types the tree nodes the hub stores.
- A `createPage` controller in the core holds the page's state: the read, live updates, drafts,
  Send and Undo. The app renders its snapshot and calls its commands.
- Comments send `quote` and `anchor`, never text offsets.
- The look follows [`DESIGN.md`](../../DESIGN.md).

## Decided

- An `Html` preview is a small web view inside its block (step 3).
- Selecting text within one paragraph is enough; a selection does not cross blocks of text
  (step 6).

## Steps

Each step is one PR, stacked on the one before.

- [x] 1. Shared rules: anchor, parts, sections, the ask stack, tree and word diffs, terminal
      lines, Sent phases, file mentions and the read-pause rule move out of the web viewer. Typed
      tree nodes. Web behaviour unchanged.
- [x] 2. First native page: the controller; prose, lists and tables; Ask and Asks; Send and Undo;
      a plain `ScrollView`; "Native page" in Settings, off by default. A block not drawn yet shows
      "Open web version". Runs in Expo Go with no new native dependency.
- [x] 3. Code, diffs, cards, pictures, diagrams (the hub's SVG, CSS variables flattened, `react-native-svg`),
      SVG, and `Html` in a small locked-down web view.
- [x] 4. Comments, threads and comments on a code line.
- [x] 5. Change marks, closed sections, earlier versions, and commenting with VoiceOver.
- [ ] 6. Comment on a selection: a patched `@bsky.app/react-native-uitextview` behind a
      `SelectableText` component, and `expo-clipboard`. Needs a new TestFlight build.
- [ ] 7. The files reader.
- [ ] 8. The native page is the default.
