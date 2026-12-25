---

name: images
title: Images and live previews
shown: help topic "images"
---

## Rules

- `Image file="/abs/path/to/screenshot.png"` shows a picture: PNG, JPEG, GIF, WebP or SVG. The path must be absolute, under your home or temp folder, and the file must really be the type its extension says. The server copies it in.
- Pictures the user sends you are not blocks: read them with `get_asset` (topic "responses"). To show one back on the page, upload your own copy with `put_asset`.
- If the server cannot read your file (it runs on another machine), upload the picture with `put_asset` (name and base64, up to 5 MB). It returns an asset name. Show it with `Image asset="…"`.
- `Image svg="…"` or a fenced `svg` block shows an SVG. Call help with topic "svg" for its rules.
- In Markdown, `![alt](4f2a9c0b1d3e.png)` shows an uploaded asset by its name. The same rule applies: no remote pictures.
- Remote pictures are not allowed: an `src=` to a web address is refused. Download the file and use `file=` or `put_asset`.
- `Html` shows a live component preview: raw HTML, CSS and JavaScript, up to 1 MB. Write it inline, or point at a file with `file=`. It runs in a sandbox with no network and no access to the server, and sizes itself to its content. `height=` sets the starting height (40 to 2000).
- Give each image an `alt` so the page can describe it.

## Examples

### A screenshot

```mdx
<Image file="/abs/path/to/screenshot.png" alt="The settings page" />
```

### Inline SVG

```mdx
<Image svg="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><rect width='10' height='10' fill='#6b8'/></svg>" alt="A green square" />
```

### A live preview, written inline

```mdx
<Html height="200">
  <style>.card { border: 1px solid #ddd; border-radius: 12px; padding: 16px }</style>
  <div class="card">Question for you</div>
</Html>
```

### A live preview from a file

```mdx
<Html file="/abs/path/to/card.html" height="300" />
```
