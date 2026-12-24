# Commenting

Three ways to comment on a page ([board](board.html); the prototypes work in a browser): A, a field
under the block; B, a popover; C, focus and margin.

**Chosen: B, popover.** The board recommended A. The owner chose B with these changes:

- In the iOS app the page handles taps, selection, highlight and threads, and the app draws the
  comment box as a card just above the keyboard, pointing at the block, which the page scrolls to
  sit just above it. It does not follow scrolling as a popover would.
- The keyboard opens as soon as a block is tapped.
- **Comment** is in the iOS selection menu.
- Thread replies and Resolve ship with it.
- In a browser, desktop or phone, it is a plain popover.
- A tap on an Ask's options never starts a comment.
