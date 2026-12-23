# Questions in the chat

Question cards drawn inside the chat, with picking, typing, skipping, sending and undo there.
[Board](board.html), sample data only.

**Superseded.** The shipped design is one slim line that points at the page
(see [Chat line](../2026-12-23-chat-line/README.md)). This board records the set-aside exploration.

![Ask, light](shots/ask-360-light.webp)
![Ask, dark](shots/ask-360-dark.webp)
![Pick, then Send](shots/yespick-360-light.webp)
![Several picked](shots/multi-360-light.webp)
![Sent](shots/sent-360-light.webp)
![Finished](shots/fin-360-light.webp)

## Options

- **A, pick, then Send (recommended).** You can change your mind before anything goes.
  It costs a second tap and more height.
- **B, one tap sends.** Shorter and faster, but a wrong tap goes out unless you undo it in time.
  It needed Undo first.

## Why it was set aside

- The card reported no height, so the host cut it off at 160 px with a scrollbar.
- The card had no dark palette and drew white in a dark chat.
- The card drew for every block the agent wrote, not only for questions.
- Cards sat inside the host's own border, which made boxes inside boxes.
