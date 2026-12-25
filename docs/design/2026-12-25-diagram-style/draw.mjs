// node draw.mjs <path to pele.js>: draws every page's diagram as today and in the three styles.
import { writeFileSync } from "node:fs"
import { PAGES, HARD } from "./pages.mjs"
import { restyle } from "./restyle.mjs"
const { parse, render } = await import(process.argv[2])
const now = { responsive: false, maxWidth: 340, padding: 2 }
const conf = { sequence: { mirrorActors: false, height: 36 }, flowchart: { rankSpacing: 40 }, state: { rankSpacing: 40 } }
const OPT = { fine: { fontSize: 15, config: conf }, soft: { fontSize: 15, config: conf }, type: { fontSize: 15, config: { ...conf, sequence: { mirrorActors: false, height: 30 } } } }
// The settings-only version: theme variables and render options, no change to the SVG.
OPT.plain = OPT.soft
// A decision is laid out as a flat shape: a diamond around a sentence takes 170px of a phone.
const ASK = { soft: "hexagon", type: "square" }
function draw(src, s, o) {
  const model = parse(src, { config: o.config }), asks = new Set()
  if (model.type === "flowchart")
    for (const n of model.nodes.values())
      if (n.type === "diamond") { asks.add(n.id); if (ASK[s]) n.type = ASK[s] }
  const r = render(model, o)
  return { ...r, svg: s === "plain" ? r.svg : restyle(r.svg, s, asks) }
}
const out = {}
for (const [set, all] of [["", Object.fromEntries(Object.entries(PAGES).map(([k, p]) => [k, p.src]))], ["hard-", HARD]])
  for (const [k, src] of Object.entries(all)) {
    const r = render(src, { ...now, idPrefix: "t" }); out[`${set}${k}-today`] = r.svg
    const row = [r.width + "x" + r.height]
    for (const s of ["fine", "soft", "type", "plain"]) { const q = draw(src, s, { ...now, ...OPT[s], idPrefix: s }); out[`${set}${k}-${s}`] = q.svg; row.push(q.width + "x" + q.height) }
    console.log(set + k, ...row)
  }
writeFileSync(new URL("diagrams.js", import.meta.url), "const PAGES=" + JSON.stringify(PAGES) + "\nconst SVG=" + JSON.stringify(out))
