// The shared step: Pele's SVG string in, restyled SVG string out. Attributes only, colours only as
// var(--pele-*), so the web's CSS and the app's flattenSvg both resolve it.
const V = { bg: "var(--_bg)", fg: "var(--_fg)", muted: "var(--_m)", line: "var(--_l)", soft: "var(--_a)", border: "var(--_b)" }
const set = (tag, a) => {
  for (const [k, v] of Object.entries(a)) {
    tag = tag.replace(new RegExp(`\\s${k}="[^"]*"`), "")
    if (v !== null) tag = tag.replace(/\s*(\/?>)$/, ` ${k}="${v}"$1`)
  }
  return tag
}
// Applies fn to each group with this class (Pele's leaf groups hold no groups).
const each = (svg, cls, fn) =>
  svg.replace(new RegExp(`<g class="(?=[^"]*\\b${cls}(?![\\w-]))[^"]*"[^>]*>(?:(?!<g\\b).)*?</g>`, "gs"), fn)
const tag = (g, name, a) => g.replace(new RegExp(`<${name}\\b[^>]*>`, "g"), (t) => set(t, typeof a === "function" ? a(t) : a))
const open = (svg, cls, a) => svg.replace(new RegExp(`<g class="${cls}"[^>]*>`, "g"), (t) => set(t, a))
const noStyle = { style: null }

export const STYLES = {
  // Hairline outlines, white shapes.
  fine: { box: { fill: V.bg, stroke: V.border, "stroke-width": 1.25, rx: 12 }, join: 1.25, edge: 1.25, dash: "4 4", label: V.muted, actor: 12, note: "line" },
  // Grey shapes without outlines, like the page's pills.
  soft: { box: { fill: V.soft, stroke: V.soft, "stroke-width": 0, rx: 14 }, join: 10, edge: 1.5, dash: "1 5", label: V.muted, actor: 14, note: "pill" },
  // No shapes: names set as type, questions in the serif.
  type: { box: { fill: V.bg, stroke: "none", rx: 0 }, join: 0, edge: 1.25, dash: "3 4", label: V.muted, actor: 0, serif: true, lines: V.fg },
}

// Pulls a polygon in, so the wide round join that softens its corners ends where the shape did.
const inset = (points, by) => {
  const p = points.trim().split(/\s+/).map((q) => q.split(",").map(Number))
  const [w, h] = [0, 1].map((k) => Math.max(...p.map((q) => Math.abs(q[k]))))
  return p.map(([x, y]) => `${+(x * (1 - by / w)).toFixed(2)},${+(y * (1 - by / h)).toFixed(2)}`).join(" ")
}

export function restyle(svg, name, asks = new Set()) {
  const s = STYLES[name], line = s.lines ?? V.muted
  // Edges: one weight and colour, a small open arrowhead with round ends in place of the triangle.
  svg = open(svg, "pele-edges", { stroke: line, "stroke-width": s.edge, "stroke-linejoin": "round" })
  svg = open(svg, "pele-lifelines", { stroke: V.border, "stroke-width": s.edge })
  svg = svg.replace(/stroke-dasharray="[34] 4"/g, `stroke-dasharray="${s.dash}"`)
  svg = svg.replace(/<path class="pele-marker" d="M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)Z"[^>]*>/g, (_, ...n) => {
    const [x, y, a, b, c, d] = n.map(Number), mx = (a + c) / 2, my = (b + d) / 2, k = 0.75
    const p = (u, v) => `${+(x + (u - x) * k).toFixed(2)},${+(y + (v - y) * k).toFixed(2)}`
    return `<path class="pele-marker" d="M${mx},${my}L${x},${y}M${p(a, b)}L${x},${y}L${p(c, d)}" fill="none"/>`
  })
  svg = open(svg, "pele-edge-labels", { fill: s.label })
  // Shapes.
  svg = each(svg, "pele-node", (g) => {
    if (/pele-state-(start|end)/.test(g)) return g.replaceAll("var(--_l)", V.fg).replace("<circle r=\"7\"", '<circle r="6"')
    const actor = g.includes("pele-actor"), ask = asks.has(/data-id="([^"]*)"/.exec(g)?.[1])
    g = tag(g, "rect", (t) => {
      const h = +/height="([\d.]+)"/.exec(t)[1], own = +(/ rx="([\d.]+)"/.exec(t)?.[1] ?? 0)
      return { ...s.box, ...noStyle, rx: actor ? Math.min(s.actor, h / 2) : own > 14 ? own : s.box.rx }
    })
    g = tag(g, "polygon", (t) => ({ ...s.box, rx: null, "stroke-width": s.join, "stroke-linejoin": "round", ...(name === "soft" ? { points: inset(/points="([^"]*)"/.exec(t)[1], s.join / 2) } : {}) }))
    g = tag(g, "path", (t) => ({ ...s.box, rx: null, ...(t.includes('fill="none"') ? { fill: "none", stroke: s.serif ? "none" : V.border, "stroke-width": 1.25 } : {}) }))
    return tag(g, "text", s.serif && ask ? { "font-family": "var(--pele-font-serif)", "font-size": 18 } : { "font-weight": s.serif ? 600 : 500 })
  })
  // Notes: an event on the page, not another box.
  svg = open(svg, "pele-notes", { fill: V.bg, stroke: "none" })
  svg = each(svg, "pele-note", (g) => {
    if (!g.includes("<rect")) { // a state's note: drop the folded corner
      g = g.replace(/<path[^>]*fill="none"[^>]*>/, "")
      return tag(g, "path", { fill: V.bg, stroke: "none" })
    }
    const r = /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(g), [x, y, w, h] = r.slice(1).map(Number)
    if (s.note === "pill") {
      g = tag(g, "rect", { fill: V.soft, stroke: "none", ...noStyle, rx: Math.min(h / 2, 17) })
      return tag(g, "text", { "font-weight": 500 })
    }
    g = tag(g, "rect", { fill: V.bg, stroke: "none", ...noStyle })
    // Like the timeline's shared moment: the words sit in one line across the lifelines.
    const words = Math.max(...[...g.matchAll(/>([^<>]+)</g)].map((m) => m[1].length)) * 7.2 + 20, side = (w - words) / 2
    const d = s.serif ? `M${x},${y}H${x + w}M${x},${y + h}H${x + w}` : side > 16 ? `M${x},${y + h / 2}h${side}M${x + w},${y + h / 2}h${-side}` : ""
    if (d) g = g.replace("<text", `<path d="${d}" stroke="${s.serif ? V.fg : V.muted}" stroke-width="1.25"/><text`)
    return tag(g, "text", s.serif ? { "font-family": "var(--pele-font-serif)", "font-size": 17 } : { "font-weight": 500 })
  })
  // Groups, frames and activations step back.
  svg = svg.replace(/<g class="pele-cluster[ "].*?<\/g>/gs, (g) => tag(tag(g, "rect", { fill: "none", stroke: V.border, "stroke-width": 1.25, rx: 14, ...noStyle }), "path", { "stroke-width": 1.25 }).replace(/<text class="pele-cluster-label"(?![^>]*fill)/, '$& font-weight="500"'))
  svg = open(svg, "pele-frames", { "stroke-width": 1.25 })
  svg = svg.replace(/<g class="pele-frame .*?<\/g>/gs, (g) => tag(g, "rect", (t) => (t.includes('fill="none"') ? { rx: 14, ...noStyle } : t.includes("--_s") ? { fill: V.bg, stroke: "none", ...noStyle, x: +/ x="([^"]*)"/.exec(t)[1] + 2, y: +/ y="([^"]*)"/.exec(t)[1] + 2, rx: 12 } : {})))
  svg = open(svg, "pele-activations", { fill: name === "soft" ? V.soft : V.bg, stroke: name === "soft" ? "none" : V.border })
  return svg
}
