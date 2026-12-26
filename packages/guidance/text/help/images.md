---

name: images
title: Images and live previews
description: "Image, Html and put_asset: showing pictures and live previews, and which paths and addresses are allowed. Load it before you show a picture or preview on a page."
group: Write the page
tasks: "show a screenshot or live preview"
covers: [Image, Html]
---

## Rules

- `Image file="…"` shows PNG, JPEG, GIF, WebP or SVG. The path must be absolute, under your home or temp folder, and the file must really be the type its extension says. The server copies it in.
- Pictures the user sends are read with `get_asset` (topic "responses"). To show one back, upload your own copy with `put_asset`.
- If the server cannot read your file (it runs on another machine), upload with `put_asset` (name and base64, up to 5 MB). It returns an asset name; show it with `Image asset="…"`.
- In Markdown, `![alt](4f2a9c0b1d3e.png)` shows an uploaded asset by name.
- Remote pictures are refused: an `src=` to a web address fails. Download the file and use `file=` or `put_asset`.
- `Html` shows a live preview: raw HTML, CSS and JavaScript, up to 1 MB, inline or with `file=`. It runs in a sandbox with no network and no server access, and sizes to its content. `height=` sets the starting height (40 to 2000).
- Give each image an `alt`.
- Show pictures on the page with `Image`; do not link to them. A link is only for a whole board or page.

## Examples

### A screenshot

```mdx
<Image file="/abs/path/to/screenshot.png" alt="The settings page" />
```
