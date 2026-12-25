# Diagrams that belong to the page

The [board](board.html) shows flow, sequence and state diagrams in today's look and three styles.
All content is invented.

- **B, soft shapes (chosen, built):** grey shapes without outlines, quiet lines, small open
  arrowheads. A decision may lose its diamond and becomes a flat hexagon.
- A, fine line and C, set in type: not built.

The shipped step is `packages/pages/src/restyle.ts`; `restyle.mjs` here is the board's sketch of it.
The board says stored diagrams keep their old look. They do not: the hub draws a diagram from its
source each time a page is read, so every page shows the new style.

![Sequence](shots/sequence-soft-390.webp)
![Flowchart](shots/flowchart-soft-390.webp)
![State](shots/state-soft-390.webp)

## Built

![Sequence](shots/built-sequence-390.webp)
![Flowchart](shots/built-flowchart-390.webp)
![State](shots/built-state-390.webp)
