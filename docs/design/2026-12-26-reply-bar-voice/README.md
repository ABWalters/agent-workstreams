# One-row reply bar, and voice from tap to sent

The app's reply bar as one row: **plus** (pictures), the message, **mic**, **Send**. It grows
upwards to six lines. While recording, each place keeps its meaning: the plus becomes discard, the
mic becomes stop, and Send stays Send.

Open `board.html` for the whole design. All content is invented.

## Chosen

- A recording ends with **stop** (read the words first) or **Send** (send directly).
- A spoken comment waits **on the page** (option A): the box closes on Add, and the comment shows
  "Writing it down…" under its block. Recordings queue.
- Spoken comments wait until you press Send. Nothing is sent by itself.
- Send is one word and a count, or only an arrow once you type. VoiceOver reads all that goes.
- A recording is never dropped by the app: it stays until it becomes text, you discard it, or the
  app closes.

## Built

`shots/design-*` are the board. `shots/built-*` are the app's real components drawn on the web with
`react-native-web` and a fake microphone and server; they are not device screenshots.

Differences from the board: the plus opens the system's action sheet, not a menu over the button;
spinners are the system's; "Writing it down…" does not shimmer.
