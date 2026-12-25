---

name: svg
title: SVG pictures
shown: help topic "svg"
---

## Rules

An SVG is a picture. Write it in a fenced `svg` block: the block's text is the SVG, and `alt="…"` after the word `svg` is its alt text. The fence is easier than an attribute, because quotes in the SVG need no escaping.

- It needs a `viewBox` (or a `width` and `height`) so it scales on a phone. Up to 200 KB.
- Allowed: shapes, `text`, `g`, `defs`, gradients, patterns, markers, clip paths and masks. `use` may point only at an `id` in the same SVG (`href="#id"`). A `style` element may hold plain CSS rules.
- Refused, and the call names the element or attribute: `script`, event handlers (`onload` and the like), `foreignObject`, `animate` and `set`, `image`, links (`a`), any `href` other than `#id`, `url()` other than `url(#id)`, CSS `@` rules and backslashes, `DOCTYPE`, and entities other than `&amp; &lt; &gt; &quot; &apos;`.
- The server makes the SVG canonical: it keeps the allowed parts and writes them back in a fixed form. The page shows it as a picture, so it takes no colours from the page and its text cannot be selected.

## Examples

### A small diagram in a fence

````mdx
```svg alt="Three steps: plan, build, ship"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80">
  <defs>
    <linearGradient id="fill"><stop offset="0" stop-color="#9c6"/><stop offset="1" stop-color="#369"/></linearGradient>
  </defs>
  <rect x="10" y="20" width="80" height="40" rx="6" fill="url(#fill)"/>
  <rect x="110" y="20" width="80" height="40" rx="6" fill="#ccc"/>
  <rect x="210" y="20" width="80" height="40" rx="6" fill="#ccc"/>
  <text x="50" y="45" text-anchor="middle" font-size="14">Plan</text>
  <text x="150" y="45" text-anchor="middle" font-size="14">Build</text>
  <text x="250" y="45" text-anchor="middle" font-size="14">Ship</text>
</svg>
```
````
