# Removed blocks take less room

A removed block used to leave a 44 px dashed box with a full block gap around it.
[Board](board.html), sample data only.

![B, one line per place](shots/B-many-390.webp)

## Options

- **A, slim line.** Each removal is one small line in its old place.
- **B, one line per place.** Neighbours removed together share a line that opens into a list.
- **C, one line for the page.** Every removal goes into one line after the last block.

## Chosen

- **B** (the board recommended C): each removal keeps its place, and neighbours cost no more than
  one.
- One block: "Removed", the name and "Show". Two or more: "N removed" and the names.
- A group is read, and marked unread, as one. "Mark unread" is in the opened line.

| Phone, two removed | Open | Old text shown |
| --- | --- | --- |
| ![Closed](shots/B-idle-390.webp) | ![Open](shots/B-open-390.webp) | ![Shown](shots/B-show-390.webp) |

![Wide screen](shots/B-idle-1100.webp)
