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
- [x] 6. Comment on a selection: a patched `@bsky.app/react-native-uitextview` behind a
      `SelectableText` component, and `expo-clipboard`. Needs a new TestFlight build.
- [x] 7. The files reader.
- [ ] 8. The native page is the default.

## Step 8: native by default, web view gone

Not built. The web view goes once the native page has no **Open web version** left and the gaps below
are closed or given up on purpose.

Still missing on the native page:

| Gap                                                              | Proposal                       |
| :--------------------------------------------------------------- | :----------------------------- |
| A `<Diff>` kept as a file shows **Open web version**             | Build: the hub sends it parsed |
| No pictures or dictation on your own answer to a question        | Build                          |
| No Nudge on a quiet page or a work row                           | Build                          |
| No note that the page is snoozed or archived, with its undo      | Build                          |
| No pictures on the Sent card                                     | Build                          |
| "Not delivered" does not say why                                 | Build                          |
| Links to a heading or footnote do nothing, in pages and in files | Build                          |
| The Finished card does not say when or how long it took          | Build                          |
| No edge marker for blocks that need you off screen               | Give up: **Answer** jumps      |
| No outline of a long file on a wide screen                       | Give up                        |
| No arrival animation for new blocks                              | Give up                        |

Then, in this order:

1. Close the gaps, and try the native page on a real iPhone and iPad. Nothing native has been seen
   on a device or simulator from the development machine (Linux).
2. Turn **Native page** on by default for one TestFlight round. The switch stays as the way back.
3. Remove `PageView`, the switch, `OpenWeb`, the bridge host and the web-only parts of
   `logic/links.ts` and `logic/chrome.ts`. `react-native-webview` stays for `Html` previews. The
   shell side of `packages/contract/src/bridge.ts` stays until no installed build uses it.
