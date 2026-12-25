---

name: svg
title: SVG pictures
description: "The fenced svg block: what is allowed, what is refused, and how the server makes it canonical. Load it before you draw an SVG."
group: Write the page
tasks: "draw a picture by hand"
covers: [svg]
---

## Rules

An SVG is a picture, written in a fenced `svg` block: the block's text is the SVG, and `alt="…"` after the word `svg` is its alt text. The fence needs no escaping of quotes.

- It needs a `viewBox` (or a `width` and `height`) so it scales on a phone. Up to 200 KB.
- Allowed: shapes, `text`, `g`, `defs`, gradients, patterns, markers, clip paths and masks. `use` may point only at an `id` in the same SVG (`href="#id"`). A `style` element may hold plain CSS rules.
- Refused, and the call names the element or attribute: `script`, event handlers (`onload` and the like), `foreignObject`, `animate` and `set`, `image`, links (`a`), any `href` other than `#id`, `url()` other than `url(#id)`, CSS `@` rules, backslashes, `DOCTYPE`, and entities other than `&amp; &lt; &gt; &quot; &apos;`.
- The server rewrites the SVG in a fixed form, keeping only the allowed parts. It shows as a picture: it takes no colours from the page, and its text cannot be selected.

## Examples

### A small diagram in a fence

````mdx
```svg alt="Three steps: plan, build, ship"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80">
  <rect x="10" y="20" width="80" height="40" rx="6" fill="#9c6"/>
  <rect x="110" y="20" width="80" height="40" rx="6" fill="#ccc"/>
  <rect x="210" y="20" width="80" height="40" rx="6" fill="#ccc"/>
</svg>
```
````
