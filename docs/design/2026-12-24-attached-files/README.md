# Files on a workstream

The agent attaches a plan, decision or finding from its repo; the user reads it on the page and
comments on it.

**Chosen: D**, a compact file row in the page (from C) with a full-screen reader (from A).
[board.html](board.html) has the four directions and their live prototypes. Screenshots of the
built viewer are `shots/built-*.webp`.

Built so far: the local hub, which reads the file from the owning session's repo. The hosted hub,
which will take uploads through a one-off link, is not built.

Where the build differs from the board:

- A comment on a file goes out of date when its quoted words leave the file.
- In the iPhone app the reader draws its own top bar; the app hides its bar while a file is open.
- A PDF opens in the browser's own viewer from a link in the reader.
- On the iOS app's native page, the composer stays under the reader and its Send takes the comments,
  an unread file named in a sentence has a dot after its title, and there is no outline.
