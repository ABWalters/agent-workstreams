# Plan: One line

- **Shared** (`packages/core`): `opening.ts` holds the delay, slow, give-up, offline and retry
  rules; `loader-line.ts` the line's geometry, sampled so SVG and `react-native-svg` draw alike.
- **Web:** `src/ui/loader/` over the page's column; a failed first read has its own screen.
- **App:** `apps/ios/src/ui/PageLoader.tsx` over the web view until the page first speaks. The app
  tells the page to draw no loader of its own, and the page says `page.failed` if its read fails.
- **Needs** `react-native-svg`, so a new native build.

## Built differently from the board

- The web loader starts with the app's script, not from `index.html`.
- The board's rows do not drive the reveal: the content fades in by section.
- On the real page the status dot is in the top bar, so the orb lands there.
- In the app the orb does not land on the dot (the dot is inside the web view): it fades.
