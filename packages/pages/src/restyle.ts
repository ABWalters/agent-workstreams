// The page's own look for flow, sequence and state diagrams, "soft shapes": grey shapes without
// outlines, quiet lines, small open arrowheads (docs/design/2026-12-25-diagram-style). Pele's SVG
// string in, restyled string out. Only presentation attributes change, and colours are only Pele's
// `var(--_x)` aliases, so the web's CSS and the app's flattenSvg both resolve them. An author's own
// `style` and `classDef` colours are CSS declarations, which still win over these attributes.
// Other diagram types keep Pele's look: their arrowheads and boxes carry meaning.

const V = {
  bg: "var(--_bg)",
  fg: "var(--_fg)",
  muted: "var(--_m)",
  soft: "var(--_a)",
  border: "var(--_b)",
}

const BOX = { fill: V.soft, stroke: V.soft, "stroke-width": 0 }
// A polygon has no radius: a wide round join in its own colour softens the corners.
const JOIN = 10

type Attributes = Record<string, string | number>

// Sets attributes on one tag. Pele puts a radius in `style`, which would beat the attribute.
function set(tag: string, attributes: Attributes): string {
  let out = tag
  if ("rx" in attributes) out = out.replace(/(\sstyle=")rx:[^;"]*;?/, "$1").replace(' style=""', "")
  // An author's outline colour needs a width to show.
  const own = /\sstyle="[^"]*\bstroke:/.test(out)
  for (const [name, value] of Object.entries(attributes)) {
    const next = own && name === "stroke-width" && value === 0 ? 1.25 : value
    out = out.replace(new RegExp(`\\s${name}="[^"]*"`), "")
    out = out.replace(/\s*(\/?>)$/, ` ${name}="${next}"$1`)
  }
  return out
}

const tags = (svg: string, name: string, attributes: Attributes | ((tag: string) => Attributes)) =>
  svg.replace(new RegExp(`<${name}\\b[^>]*>`, "g"), (tag) =>
    set(tag, typeof attributes === "function" ? attributes(tag) : attributes),
  )

const open = (svg: string, name: string, attributes: Attributes) =>
  svg.replace(new RegExp(`<g class="${name}"[^>]*>`, "g"), (tag) => set(tag, attributes))

// Applies `change` to each group with this class. These are leaf groups: they hold no groups.
const each = (svg: string, name: string, change: (group: string) => string) =>
  svg.replace(
    new RegExp(`<g class="(?=[^"]*\\b${name}(?![\\w-]))[^"]*"[^>]*>(?:(?!<g\\b).)*?</g>`, "gs"),
    change,
  )

const number = (tag: string, name: string) =>
  Number(new RegExp(`\\s${name}="(-?[\\d.]+)"`).exec(tag)?.[1] ?? 0)

const round = (n: number) => Number(n.toFixed(2))

// Pulls a polygon in, so the wide join ends where the shape did.
function inset(tag: string): string {
  const points = (/\spoints="([^"]*)"/.exec(tag)?.[1] ?? "")
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(",").map(Number) as [number, number])
  const w = Math.max(...points.map(([x]) => Math.abs(x)))
  const h = Math.max(...points.map(([, y]) => Math.abs(y)))
  const by = JOIN / 2
  return points.map(([x, y]) => `${round(x * (1 - by / w))},${round(y * (1 - by / h))}`).join(" ")
}

const NUM = "([-\\d.]+),([-\\d.]+)"

// A filled triangle becomes a small open arrowhead. An async message was already open, so it keeps
// one barb only and stays different from a plain one.
function arrowheads(svg: string): string {
  const open = new RegExp(`<path class="pele-marker" d="M${NUM}L${NUM}L${NUM}"[^>]*>`, "g")
  const filled = new RegExp(`<path class="pele-marker" d="M${NUM}L${NUM}L${NUM}Z"[^>]*>`, "g")
  return svg
    .replace(open, '<path class="pele-marker" d="M$1,$2L$3,$4" fill="none"/>')
    .replace(filled, (_, ...found: string[]) => {
      const [x = 0, y = 0, a = 0, b = 0, c = 0, d = 0] = found.slice(0, 6).map(Number)
      const near = (u: number, v: number) =>
        `${round(x + (u - x) * 0.75)},${round(y + (v - y) * 0.75)}`
      const tail = `M${round((a + c) / 2)},${round((b + d) / 2)}L${x},${y}`
      return `<path class="pele-marker" d="${tail}M${near(a, b)}L${x},${y}L${near(c, d)}" fill="none"/>`
    })
}

function node(group: string): string {
  if (/pele-state-(start|end)/.test(group)) {
    return group.replaceAll("var(--_l)", V.fg).replace('<circle r="7"', '<circle r="6"')
  }
  const actor = group.includes("pele-actor")
  let out = tags(group, "rect", (tag) => {
    const own = number(tag, "rx")
    const rx = actor ? Math.min(14, number(tag, "height") / 2) : own > 14 ? own : 14
    return { ...BOX, rx }
  })
  out = tags(out, "polygon", (tag) => ({
    ...BOX,
    "stroke-width": JOIN,
    "stroke-linejoin": "round",
    points: inset(tag),
  }))
  // A stick figure's head stays an outline, like the rest of it.
  if (!group.includes("pele-actor-actor")) out = tags(out, "circle", BOX)
  out = tags(out, "path", (tag) =>
    tag.includes('fill="none"') ? { stroke: V.border, "stroke-width": 1.25 } : BOX,
  )
  return tags(out, "text", { "font-weight": 500 })
}

// A note reads as an event on the page: a grey pill, or for a state's note just its words.
function note(group: string): string {
  if (!group.includes("<rect")) {
    const flat = group.replace(/<path[^>]*fill="none"[^>]*>/, "")
    return tags(flat, "path", { fill: V.bg, stroke: "none" })
  }
  const pill = tags(group, "rect", (tag) => ({
    fill: V.soft,
    stroke: "none",
    rx: Math.min(number(tag, "height") / 2, 17),
  }))
  return tags(pill, "text", { "font-weight": 500 })
}

// Groups and the frames of alt, loop and the like step back.
function cluster(group: string): string {
  const framed = tags(group, "rect", {
    fill: "none",
    stroke: V.border,
    "stroke-width": 1.25,
    rx: 14,
  })
  return tags(framed, "path", { "stroke-width": 1.25 }).replace(
    /<text class="pele-cluster-label"(?![^>]*font-weight)/,
    '$& font-weight="500"',
  )
}

function frame(group: string): string {
  return tags(group, "rect", (tag): Attributes => {
    if (tag.includes('fill="none"')) return { rx: 14 }
    if (!tag.includes("--_s")) return {}
    // The frame's label tab sits just inside the frame.
    const at = { x: number(tag, "x") + 2, y: number(tag, "y") + 2 }
    return { fill: V.bg, stroke: "none", rx: 12, ...at }
  })
}

export function restyle(svg: string): string {
  if (!/^<svg[^>]*\sclass="pele pele-(flowchart|sequence|state)"/.test(svg)) return svg
  let out = open(svg, "pele-edges", {
    stroke: V.muted,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  })
  out = open(out, "pele-lifelines", { stroke: V.border, "stroke-width": 1.5 })
  out = out.replace(/stroke-dasharray="[34] 4"/g, 'stroke-dasharray="1 5"')
  out = arrowheads(out)
  out = open(out, "pele-edge-labels", { fill: V.muted })
  out = each(out, "pele-node", node)
  out = open(out, "pele-notes", { fill: V.bg, stroke: "none" })
  out = each(out, "pele-note", note)
  out = out.replace(/<g class="pele-cluster[ "].*?<\/g>/gs, cluster)
  out = open(out, "pele-frames", { "stroke-width": 1.25 })
  out = out.replace(/<g class="pele-frame .*?<\/g>/gs, frame)
  return open(out, "pele-activations", { fill: V.soft, stroke: "none" })
}
