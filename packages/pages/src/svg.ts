// SVG as an image. The text an agent sends is read as XML, checked against an allowlist of
// elements and attributes, and written back in a canonical form. The hub stores and shows only that
// output, never the agent's text, so a rejected construct cannot reach the page.
//
// Refused: any element not on the list (script, foreignObject, animate, set, image, a), any event
// handler, any href other than "#id", any url() other than "#id", CSS @-rules and backslash escapes,
// DOCTYPE and declarations, and entity references other than the five XML ones. Viewed as an <img>,
// the result cannot run script or load anything; this allowlist is the write-time check that keeps it so.

export const MAX_SVG_BYTES = 200 * 1024

const SVG_NS = "http://www.w3.org/2000/svg"
const XLINK_NS = "http://www.w3.org/1999/xlink"
const MAX_DEPTH = 64

// Presentation attributes any element may carry.
const COMMON = new Set([
  "id",
  "class",
  "style",
  "transform",
  "opacity",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "clip-path",
  "clip-rule",
  "mask",
  "marker-start",
  "marker-mid",
  "marker-end",
  "color",
  "display",
  "visibility",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "letter-spacing",
  "text-decoration",
  "vector-effect",
  "shape-rendering",
  "role",
  "aria-label",
  "aria-hidden",
])

const GEOMETRY = ["x", "y", "width", "height"]
const GRADIENT = ["gradientUnits", "gradientTransform", "spreadMethod"]
const PATTERN = [...GEOMETRY, "patternUnits", "patternContentUnits", "patternTransform", "viewBox"]

// Element name -> the attributes it may carry beyond COMMON. Anything not listed is refused.
const ELEMENTS: Record<string, string[]> = {
  svg: ["xmlns", "xmlns:xlink", "version", "viewBox", "preserveAspectRatio", ...GEOMETRY],
  g: [],
  defs: [],
  title: [],
  desc: [],
  path: ["d"],
  rect: [...GEOMETRY, "rx", "ry"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
  polyline: ["points"],
  polygon: ["points"],
  text: ["x", "y", "dx", "dy", "rotate", "textLength", "lengthAdjust"],
  tspan: ["x", "y", "dx", "dy", "rotate"],
  linearGradient: ["x1", "y1", "x2", "y2", ...GRADIENT],
  radialGradient: ["cx", "cy", "r", "fx", "fy", ...GRADIENT],
  stop: ["offset", "stop-color", "stop-opacity"],
  marker: [
    "markerWidth",
    "markerHeight",
    "markerUnits",
    "refX",
    "refY",
    "orient",
    "viewBox",
    "preserveAspectRatio",
  ],
  clipPath: ["clipPathUnits"],
  mask: ["maskUnits", "maskContentUnits", ...GEOMETRY],
  pattern: PATTERN,
  use: [...GEOMETRY, "href", "xlink:href"],
  style: ["type"],
}

// Elements whose text is content. Anywhere else, text is refused unless it is only whitespace.
const TEXT_ELEMENTS = new Set(["text", "tspan", "title", "desc", "style"])

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const ID = /^[A-Za-z_][\w.-]*$/
const ID_REF = /^#[A-Za-z_][\w.-]*$/
// url(#id), quoted or not. Sticky: test it at a position with lastIndex.
const URL_REF = /url\(\s*(["']?)#[A-Za-z_][\w.-]*\1\s*\)/iy
const NAME = /[A-Za-z_][\w.:-]*/y
const ATTR = /\s*([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y
const CLOSE = /<\/([A-Za-z_][\w.:-]*)\s*>/y
const STYLE_END = /<\/style\s*>/g

export type SvgResult = { svg: string } | { problem: string }

type Element = { name: string; attrs: [string, string][]; children: Child[] }
type Child = Element | { text: string }

class SvgFault extends Error {}

function fault(message: string): never {
  throw new SvgFault(message)
}

// Returns the canonical SVG, or the first problem found. Pure. The output is canonical again:
// canonicalSvg(out) gives out back.
export function canonicalSvg(source: string): SvgResult {
  if (new TextEncoder().encode(source).length > MAX_SVG_BYTES) {
    return { problem: `svg is over ${MAX_SVG_BYTES / 1024} KB` }
  }
  try {
    const root = parseSvg(source)
    if (root.name !== "svg") fault("the root must be <svg>")
    checkElement(root, 1)
    if (!hasAttr(root, "viewBox") && !(hasAttr(root, "width") && hasAttr(root, "height"))) {
      fault("svg needs a viewBox (or width and height) so it scales on a phone")
    }
    return { svg: write(withNamespaces(root)) }
  } catch (error) {
    if (error instanceof SvgFault) return { problem: `svg: ${error.message}` }
    throw error
  }
}

const hasAttr = (el: Element, name: string) => el.attrs.some(([k]) => k === name)

// The text as a browser reads a scheme: without spaces, tabs or other control characters.
const visible = (text: string) => [...text].filter((c) => c.trim() !== "" && c >= " ").join("")

// Reads the document. Only the XML declaration may precede the root; comments are dropped, CDATA is
// text, and everything else (declarations, processing instructions, unknown entities) is refused.
function parseSvg(src: string): Element {
  let i = 0
  // Whitespace must follow "xml": <?xml-stylesheet ...?> is a processing instruction, not a declaration.
  const decl = /^﻿?\s*<\?xml\s[^>]*\?>/.exec(src)
  if (decl) i = decl[0].length
  const stack: Element[] = []
  let root: Element | null = null
  while (i < src.length) {
    const lt = src.indexOf("<", i)
    const end = lt === -1 ? src.length : lt
    const raw = src.slice(i, end)
    if (raw !== "") {
      // Spaces between tspans are content; elsewhere only non-blank text is kept.
      const top = stack.at(-1)
      if (!top && raw.trim() !== "") fault("text outside the <svg> element")
      if (top && (TEXT_ELEMENTS.has(top.name) || raw.trim() !== "")) {
        top.children.push({ text: decodeText(raw) })
      }
    }
    if (lt === -1) break
    i = lt
    if (src.startsWith("<!--", i)) {
      const close = src.indexOf("-->", i + 4)
      if (close === -1) fault("unclosed comment")
      i = close + 3
    } else if (src.startsWith("<![CDATA[", i)) {
      const close = src.indexOf("]]>", i + 9)
      if (close === -1) fault("unclosed CDATA section")
      const top = stack.at(-1)
      if (!top) fault("text outside the <svg> element")
      top.children.push({ text: src.slice(i + 9, close) })
      i = close + 3
    } else if (src.startsWith("<!", i) || src.startsWith("<?", i)) {
      fault("declarations, DOCTYPE and processing instructions are not allowed")
    } else if (src.startsWith("</", i)) {
      CLOSE.lastIndex = i
      const close = CLOSE.exec(src)
      if (!close) fault("malformed closing tag")
      const top = stack.pop()
      if (!top || top.name !== close[1]) fault(`</${close[1]}> does not match its opening tag`)
      i = CLOSE.lastIndex
    } else {
      const tag = readOpenTag(src, i)
      if (!stack.length && root) fault("one <svg> element per image")
      const parent = stack.at(-1)
      if (parent) parent.children.push(tag.element)
      else root = tag.element
      i = tag.end
      if (tag.element.name === "style" && !tag.selfClosing) {
        // Raw text up to </style>: the element is never pushed, so the stack is untouched.
        const body = readStyle(src, i)
        tag.element.children.push({ text: body.text })
        i = body.end
      } else if (!tag.selfClosing) {
        stack.push(tag.element)
        if (stack.length > MAX_DEPTH) fault("the image is nested too deeply")
      }
    }
  }
  if (stack.length) fault(`<${stack.at(-1)?.name}> is never closed`)
  if (!root) fault("there is no <svg> element")
  return root
}

// An opening tag and its attributes, values decoded here. Scans from `start` with sticky regexes so
// a large image costs linear time.
function readOpenTag(
  src: string,
  start: number,
): { element: Element; end: number; selfClosing: boolean } {
  NAME.lastIndex = start + 1
  const named = NAME.exec(src)
  if (!named) fault("malformed tag")
  const name = named[0]
  if (name.includes(":")) fault(`<${name}> uses a namespace prefix, which is not allowed`)
  const attrs: [string, string][] = []
  let i = NAME.lastIndex
  for (;;) {
    while (i < src.length && /\s/.test(src[i] ?? "")) i++
    if (src.startsWith("/>", i)) {
      return { element: { name, attrs, children: [] }, end: i + 2, selfClosing: true }
    }
    if (src[i] === ">")
      return { element: { name, attrs, children: [] }, end: i + 1, selfClosing: false }
    ATTR.lastIndex = i
    const attr = ATTR.exec(src)
    if (!attr) fault(`<${name}> has a malformed attribute`)
    const key = attr[1] ?? ""
    if (attrs.some(([k]) => k === key)) fault(`<${name}> repeats the attribute ${key}`)
    const raw = attr[2] ?? attr[3] ?? ""
    if (raw.includes("<")) fault(`${key} on <${name}> may not contain <`)
    attrs.push([key, decodeText(raw)])
    i = ATTR.lastIndex
  }
}

// The body of <style>, read raw up to its closing tag. Markup inside it is refused.
function readStyle(src: string, start: number): { text: string; end: number } {
  STYLE_END.lastIndex = start
  const found = STYLE_END.exec(src)
  if (!found) fault("<style> is never closed")
  let css = src.slice(start, found.index).trim()
  const cdata = /^<!\[CDATA\[([\s\S]*)\]\]>$/.exec(css)
  if (cdata) css = cdata[1] ?? ""
  if (css.includes("<")) fault("markup is not allowed inside <style>")
  return { text: decodeText(css), end: found.index + found[0].length }
}

// Only the five XML entities. Any other reference, numeric ones included, is refused: an encoded
// "javascript:" or "#" would otherwise hide from the checks and be decoded later.
function decodeText(raw: string): string {
  if (/&(?!(?:amp|lt|gt|quot|apos);)/.test(raw)) {
    fault("entity references other than &amp; &lt; &gt; &quot; &apos; are not allowed")
  }
  return raw.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITY[name] ?? "")
}

// The allowlist, element by element. Throws on the first refused construct.
function checkElement(el: Element, depth: number): void {
  if (depth > MAX_DEPTH) fault("the image is nested too deeply")
  const allowed = ELEMENTS[el.name]
  if (!allowed) fault(`<${el.name}> is not allowed in an image`)
  for (const [key, value] of el.attrs) checkAttr(el, key, value, allowed)
  for (const child of el.children) {
    if ("text" in child) {
      if (child.text.trim() === "") continue
      if (!TEXT_ELEMENTS.has(el.name)) fault(`text is not allowed inside <${el.name}>`)
      if (el.name === "style") checkCss(child.text)
    } else {
      checkElement(child, depth + 1)
    }
  }
}

function checkAttr(el: Element, key: string, value: string, allowed: string[]): void {
  if (key.toLowerCase().startsWith("on")) {
    fault(`event handler ${key} on <${el.name}> is not allowed`)
  }
  if (key === "xmlns" && value === SVG_NS) return
  if (key === "xmlns:xlink" && value === XLINK_NS) return
  if (key.startsWith("xmlns")) fault(`namespace ${key}="${value}" is not allowed`)
  if (key === "href" || key === "xlink:href") {
    if (el.name !== "use") fault(`${key} is only allowed on <use>`)
    if (!ID_REF.test(value)) fault(`${key} on <use> must be #id, a reference inside this image`)
    return
  }
  if (!COMMON.has(key) && !allowed.includes(key)) {
    fault(`attribute ${key} is not allowed on <${el.name}>`)
  }
  if (key === "id" && !ID.test(value)) fault(`id "${value}" must start with a letter`)
  if (/(javascript|vbscript|data):/i.test(visible(value))) {
    fault(`${key} may not hold a script or data URL`)
  }
  if (/url\s*\(/i.test(value)) checkUrls(key, value)
  if (key === "style") checkCss(value)
}

// url() may name only an id inside this image, as in fill="url(#grad)".
function checkUrls(key: string, value: string): void {
  for (const m of value.matchAll(/url\s*\(/gi)) {
    URL_REF.lastIndex = m.index ?? 0
    if (!URL_REF.test(value)) fault(`${key} may use url() only for #id inside this image`)
  }
}

// CSS in a style element or a style attribute. No @-rules (so no @import or @font-face), no
// backslash escapes (which could spell those words), no functions that take a URL, and url() only
// for #id.
function checkCss(css: string): void {
  if (/[@\\]/.test(css)) fault("CSS may not use @ rules or backslash escapes")
  if (
    /(?:image-set|image|cross-fade|element|expression)\s*\(|-moz-binding|behavior\s*:/i.test(css)
  ) {
    fault("CSS may not load images or run expressions")
  }
  for (const m of css.matchAll(/url\s*\(/gi)) {
    URL_REF.lastIndex = m.index ?? 0
    if (!URL_REF.test(css)) fault("CSS url() may point only at #id inside this image")
  }
}

// The root declares the namespaces a standalone image needs, so an <img> data URL parses as SVG.
function withNamespaces(root: Element): Element {
  const rest = root.attrs.filter(([k]) => k !== "xmlns" && k !== "xmlns:xlink")
  const next: [string, string][] = [["xmlns", SVG_NS]]
  if (usesXlink(root)) next.push(["xmlns:xlink", XLINK_NS])
  return { ...root, attrs: [...next, ...rest] }
}

function usesXlink(el: Element): boolean {
  return (
    el.attrs.some(([k]) => k === "xlink:href") ||
    el.children.some((c) => "name" in c && usesXlink(c))
  )
}

// Canonical text: attributes in source order, no whitespace between elements, escaped text.
function write(el: Element): string {
  const attrs = el.attrs.map(([k, v]) => ` ${k}="${escapeXml(v, true)}"`).join("")
  const kept = el.children.filter(
    (c) => !("text" in c) || TEXT_ELEMENTS.has(el.name) || c.text.trim() !== "",
  )
  if (kept.length === 0) return `<${el.name}${attrs}/>`
  const body = kept.map((c) => ("text" in c ? escapeXml(c.text, false) : write(c))).join("")
  return `<${el.name}${attrs}>${body}</${el.name}>`
}

function escapeXml(text: string, attribute: boolean): string {
  const out = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  return attribute ? out.replace(/"/g, "&quot;") : out
}
