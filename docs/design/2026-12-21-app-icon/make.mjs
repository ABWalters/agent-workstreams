// Builds the six Workstreams icon directions (1024 SVGs) and board.html. Run: node make.mjs
import { writeFileSync } from "node:fs"
import { join } from "node:path"

const dir = new URL(".", import.meta.url).pathname
const C = {
  ink: "#1f2330", indigo: "#262c8a", cobalt: "#4352cf", sky: "#5db3f2", violet: "#8b6cf0",
  ice: "#dfe8ff", teal: "#33c2ae", coral: "#ff8a6b", white: "#ffffff",
}
const svg = (body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">` +
  `<defs>${defs}</defs>${body}</svg>\n`
const grain = (id, alpha) =>
  `<filter id="${id}" x="0" y="0" width="100%" height="100%">` +
  `<feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/>` +
  `<feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.6 1.15"/>` +
  `<feComponentTransfer><feFuncA type="linear" slope="${alpha}"/></feComponentTransfer></filter>`
const blob = (id, color) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}"/>` +
  `<stop offset=".55" stop-color="${color}" stop-opacity=".75"/>` +
  `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

const icons = [
  {
    id: "orbit", name: "A · Orbit", field: "Abstract orb + stream",
    note: "The current grain orb, kept, with one stream orbiting it. Brand continuity; on deep indigo so it stops reading as a pale bubble.",
    svg: svg(
      `<rect width="1024" height="1024" fill="url(#bg)"/>
<g transform="rotate(-22 512 512)">
 <ellipse cx="512" cy="512" rx="344" ry="100" fill="none" stroke="${C.sky}" stroke-width="30" opacity=".55" clip-path="url(#top)"/>
</g>
<g clip-path="url(#orb)">
 <circle cx="512" cy="512" r="236" fill="${C.cobalt}"/>
 <circle cx="400" cy="418" r="246" fill="url(#bs)"/>
 <circle cx="640" cy="626" r="208" fill="url(#bv)"/>
 <circle cx="580" cy="350" r="144" fill="url(#bi)" opacity=".55"/>
 <circle cx="512" cy="512" r="236" fill="url(#sh)"/>
 <rect width="1024" height="1024" filter="url(#g)"/>
</g>
<g transform="rotate(-22 512 512)">
 <ellipse cx="512" cy="512" rx="344" ry="100" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" clip-path="url(#bot)"/>
</g>`,
      `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.indigo}"/><stop offset="1" stop-color="${C.ink}"/></linearGradient>
${blob("bs", C.sky)}${blob("bv", C.violet)}${blob("bi", C.ice)}
<linearGradient id="sh" x1=".15" y1=".1" x2=".85" y2=".95"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${C.ink}" stop-opacity=".38"/></linearGradient>
<clipPath id="orb"><circle cx="512" cy="512" r="236"/></clipPath>
<clipPath id="top"><rect width="1024" height="512"/></clipPath>
<clipPath id="bot"><rect y="512" width="1024" height="512"/></clipPath>
${grain("g", 0.16)}`,
    ),
  },
  {
    id: "w-braid", name: "B · W braid", field: "Lettermark",
    note: "A W drawn as one stroke in two tones: two streams that meet. Flat cobalt, white and sky. Names the app at a glance.",
    svg: svg(
      `<rect width="1024" height="1024" fill="${C.cobalt}"/>
<polyline points="512,420 652,724 792,300" fill="none" stroke="#a9d6fa" stroke-width="96" stroke-linecap="round" stroke-linejoin="round"/>
<polyline points="232,300 372,724 512,420" fill="none" stroke="#fff" stroke-width="96" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: "lanes", name: "C · Lanes", field: "Parallel streams",
    note: "Three lanes at different progress, the agent's lane in cobalt with a head. Reads as 'several things moving'. Ink on white, the hub's own UI.",
    svg: svg(
      `<rect width="1024" height="1024" fill="#fff"/>
<g stroke-linecap="round" stroke-width="88" fill="none">
 <line x1="236" y1="336" x2="788" y2="336" stroke="#eceef3"/>
 <line x1="236" y1="512" x2="788" y2="512" stroke="#eceef3"/>
 <line x1="236" y1="688" x2="788" y2="688" stroke="#eceef3"/>
 <line x1="236" y1="336" x2="560" y2="336" stroke="${C.ink}"/>
 <line x1="236" y1="512" x2="700" y2="512" stroke="${C.cobalt}"/>
 <line x1="236" y1="688" x2="420" y2="688" stroke="#9a9dab"/>
</g>
<circle cx="700" cy="512" r="72" fill="#fff" stroke="${C.cobalt}" stroke-width="30"/>`,
    ),
  },
  {
    id: "stack", name: "D · Stack", field: "Layered cards",
    note: "Three workstream cards fanned back to front; the front card carries a title bar and a needs-you dot. On ice, the current icon's field.",
    svg: svg(
      `<rect width="1024" height="1024" fill="${C.ice}"/>
<rect x="300" y="208" width="480" height="340" rx="64" fill="#aeb7f0" transform="rotate(8 540 378)"/>
<rect x="268" y="318" width="480" height="340" rx="64" fill="#7480e0" transform="rotate(-4 508 488)"/>
<rect x="244" y="440" width="536" height="380" rx="72" fill="${C.cobalt}"/>
<rect x="318" y="540" width="270" height="56" rx="28" fill="#fff"/>
<rect x="318" y="650" width="180" height="40" rx="20" fill="#fff" opacity=".55"/>
<circle cx="688" cy="568" r="40" fill="${C.coral}"/>`,
    ),
  },
  {
    id: "confluence", name: "E · Confluence", field: "Minimal glyph",
    note: "One white line glyph: three streams merge into one and leave, with a sky node where they meet. Ink field. Strongest silhouette at 60px.",
    svg: svg(
      `<rect width="1024" height="1024" fill="${C.ink}"/>
<g fill="none" stroke="#fff" stroke-width="64" stroke-linecap="round">
 <path d="M 236 312 C 420 312 420 512 560 512"/>
 <path d="M 236 512 L 560 512"/>
 <path d="M 236 712 C 420 712 420 512 560 512"/>
 <path d="M 560 512 L 788 512"/>
</g>
<circle cx="560" cy="512" r="70" fill="${C.sky}" stroke="${C.ink}" stroke-width="28"/>`,
    ),
  },
  {
    id: "aurora", name: "F · Aurora", field: "Textured gradient",
    note: "Pure colour and grain: a cobalt to violet field with sky and coral light, and one white node. Stretches the palette; identity by colour alone.",
    svg: svg(
      `<rect width="1024" height="1024" fill="${C.cobalt}"/>
<circle cx="180" cy="160" r="720" fill="url(#a1)"/>
<circle cx="960" cy="980" r="640" fill="url(#a2)"/>
<circle cx="900" cy="120" r="420" fill="url(#a3)"/>
<circle cx="120" cy="1000" r="460" fill="url(#a4)"/>
<path d="M -60 760 C 260 560 560 860 1100 360" fill="none" stroke="#fff" stroke-width="150" opacity=".22" filter="url(#blur)"/>
<rect width="1024" height="1024" filter="url(#g)"/>
<circle cx="512" cy="512" r="92" fill="#fff"/>
<circle cx="512" cy="512" r="150" fill="none" stroke="#fff" stroke-width="18" opacity=".45"/>`,
      `${blob("a1", C.sky)}${blob("a2", C.violet)}${blob("a3", C.coral)}${blob("a4", C.indigo)}
<filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="40"/></filter>
${grain("g", 0.22)}`,
    ),
  },
]

for (const i of icons) writeFileSync(join(dir, `${i.id}.svg`), i.svg)

// Simple stand-ins for neighbouring apps on a home screen row (not real app art).
const others = [
  { label: "Messages", bg: "linear-gradient(#6ee36a,#27c13a)", glyph: "💬" },
  { label: "Calendar", bg: "#fff", glyph: "<b style='color:#e33;font:600 9px system-ui;display:block'>MON</b><b style='font:300 26px system-ui;color:#111'>21</b>" },
  { label: "Settings", bg: "linear-gradient(#a7a9ae,#7b7e85)", glyph: "⚙️" },
]
const app = (src, label, size = 60) =>
  `<div class="app"><div class="ico" style="width:${size}px;height:${size}px">${src}</div><span>${label}</span></div>`
const row = (i, theme) =>
  `<div class="phone ${theme}"><div class="row">` +
  app(`<div class="fake" style="background:${others[0].bg}">${others[0].glyph}</div>`, others[0].label) +
  app(`<img src="${i.id}.svg">`, "Workstreams") +
  app(`<div class="fake" style="background:${others[1].bg}">${others[1].glyph}</div>`, others[1].label) +
  app(`<div class="fake" style="background:${others[2].bg}">${others[2].glyph}</div>`, others[2].label) +
  `</div></div>`

const card = (i) => `<section class="card">
<header><h2>${i.name}</h2><span class="tag">${i.field}</span></header>
<p>${i.note}</p>
<div class="sizes">
 <figure><div class="big"><img src="${i.id}.svg"><div class="safe"></div></div><figcaption>large · dashed = maskable 80% safe circle</figcaption></figure>
 <div class="col">
  <figure><div class="ico" style="width:180px;height:180px"><img src="${i.id}.svg"></div><figcaption>180 · iOS mask</figcaption></figure>
  <div class="smalls">
   <figure><div class="ico" style="width:60px;height:60px"><img src="${i.id}.svg"></div><figcaption>60</figcaption></figure>
   <figure><div class="mask"><img src="${i.id}.svg"></div><figcaption>maskable crop</figcaption></figure>
  </div>
 </div>
</div>
${row(i, "light")}${row(i, "dark")}
</section>`

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Workstreams · icon directions</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600&family=Newsreader:opsz,wght@6..72,500&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;padding:40px;background:#fff;color:#1f2330;font:14px/1.45 "Hanken Grotesk",system-ui}
h1{font:500 38px "Newsreader",serif;margin:0 0 4px}h1 em{color:#6b6e76}
.lede{color:#6b6e76;margin:0 0 28px;max-width:860px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
.card{border:1px solid #e4e4e7;border-radius:20px;padding:20px}
.card header{display:flex;align-items:baseline;gap:10px}h2{font:500 22px "Newsreader",serif;margin:0}
.tag{font-size:12px;background:#f4f4f5;border-radius:99px;padding:2px 10px;color:#6b6e76}
.card p{color:#6b6e76;margin:6px 0 14px;min-height:60px}
.sizes{display:flex;gap:16px;align-items:flex-start}
figure{margin:0}figcaption{font-size:11px;color:#6b6e76;margin-top:4px}
.big{position:relative;width:220px;height:220px}.big img{width:100%;height:100%;display:block}
.safe{position:absolute;inset:10%;border:1.5px dashed #ff3b6b;border-radius:50%}
.ico{border-radius:22.37%;overflow:hidden;box-shadow:0 0 0 .5px rgba(0,0,0,.12)}.ico img{width:100%;height:100%;display:block}
.col{display:flex;flex-direction:column;gap:10px}.smalls{display:flex;gap:16px}
.mask{width:60px;height:60px;border-radius:50%;overflow:hidden}.mask img{width:125%;height:125%;margin:-12.5%;display:block}
.phone{margin-top:12px;border-radius:16px;padding:16px 12px 10px}
.phone.light{background:linear-gradient(135deg,#f6d8c8,#cfe0f7 60%,#e9e3f7)}
.phone.dark{background:linear-gradient(135deg,#0b1020,#1b2347 55%,#2b1631)}
.row{display:flex;justify-content:space-around}
.app{display:flex;flex-direction:column;align-items:center;gap:4px;width:72px}
.app span{font:500 11px system-ui;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.4);white-space:nowrap}
.phone.light .app span{color:#1f2330;text-shadow:none}
.fake{width:100%;height:100%;display:grid;place-items:center;font-size:30px;text-align:center;line-height:1}
.rec{margin-top:28px;padding:16px 20px;border-left:3px solid #4352cf;background:#fff;max-width:900px}
</style></head><body>
<h1>Workstreams icon. <em>Six directions.</em></h1>
<p class="lede">Each icon is a full-bleed opaque 1024 square SVG with no pre-rounded corners. iOS applies the mask (shown at 180 and 60). The dashed circle is the 80% maskable safe zone; the round crop shows what Android or a maskable manifest entry would keep. The neighbouring apps are simple stand-ins.</p>
<div class="grid">${icons.map(card).join("\n")}</div>
<div class="rec"><b>Recommend iterating on C · Lanes and A · Orbit.</b> Lanes says "workstreams" literally, matches the hub's ink-on-white UI and stays crisp at 60px. Orbit keeps the orb people already know and fixes the pale, low-contrast current icon. E · Confluence is the runner-up if you want a pure glyph.</div>
</body></html>`
writeFileSync(join(dir, "board.html"), html)
