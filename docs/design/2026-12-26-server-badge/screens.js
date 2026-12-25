// One badge, three variants, every place a server shows. Servers and threads are invented.
const svg = (d, s, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
// Lucide outlines stand in for the SF Symbols named on the board.
const P = {
  rack: '<rect width="20" height="8" x="2" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 6h.01M6 18h.01"/>',
  desktop: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/>',
  laptop: '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2zM20.054 15.987H3.946"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  hammer: '<path d="m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9M18 15l4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  terminal: '<path d="M12 19h8M4 17l6-6-6-6"/>',
  leaf: '<path d="M11 20a10 10 0 0010-10 25.9 25.9 0 00-1.04-7.281 1 1 0 00-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0011 20"/><path d="M2 21a5 5 0 012.911-4.544C7.613 15.212 8.351 15.24 11 13"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
  off: '<path d="M12 20h.01M8.5 16.429a5 5 0 0 1 7 0M5 12.859a10 10 0 0 1 5.17-2.69M19 12.859a10 10 0 0 0-2.007-1.523M2 8.82a15 15 0 0 1 4.177-2.643M22 8.82a15 15 0 0 0-11.288-3.764M2 2l20 20"/>',
  key: '<circle cx="8" cy="9" r="4.5"/><path d="M11.5 12 19 19.5M16 16.5l2.5-2.5"/>',
  back: '<path d="m15 5-7 7 7 7"/>', fwd: '<path d="m9 5 7 7-7 7"/>', filter: '<path d="M3 7h18M6.5 12h11M10 17h4"/>',
  yes: '<path d="m5 12 5 5 9-10"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M7 7l10 10M17 7 7 17"/>',
  pen: '<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.5 3.5a2 2 0 0 1 2.8 2.8L13 14.5 9.5 15l.5-3.5z"/>',
  pic: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  side: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',
}
const ic = (n, s = 20, w) => svg(P[n], s, w)
// DESIGN.md's own mark: one server, three spokes.
const mark = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" aria-hidden="true"><g stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M8 8.6V2.6M8 8.6l5.2 3M8 8.6l-5.2 3"/></g><g fill="currentColor"><circle cx="8" cy="8.6" r="2.6"/><circle cx="8" cy="2.6" r="2"/><circle cx="13.2" cy="11.6" r="2"/><circle cx="2.8" cy="11.6" r="2"/></g></svg>`
const dots = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'

// kind: what variant A draws. pick: the symbol chosen for it in variant B.
const SV = {
  of: { n: "Official server", official: 1 },
  st: { n: "Studio", kind: "desktop", pick: "hammer" },
  gr: { n: "Greenhouse and allotment", kind: "desktop", pick: "leaf" },
  no: { n: "Field notes", kind: "cloud", pick: "book" },
}

// THE BADGE. size: card | bar | row | say. full: also names the official server.
let V = "A"
const glyph = (s, px) => {
  const box = px + 5
  if (V === "C") return `<i class="tile ${s.official ? "ofc" : ""}" style="width:${box}px;height:${box}px;border-radius:${Math.round(box * 0.3)}px;font-size:${Math.round(px * 0.8)}px">${s.official ? mark(px - 1) : s.n[0]}</i>`
  return s.official ? mark(px + 1) : ic(V === "B" ? s.pick : s.kind, px, px < 16 ? 2.2 : 1.9)
}
const PX = { card: 13, bar: 12, row: 20, say: 13 }
const badge = (id, o = {}) => {
  const s = SV[id]
  const size = o.size || "card"
  // The official server is its sign alone in a card or a bar. In a phone's narrow bar, B and C
  // use the sign alone for every server.
  const bare = !o.full && (s.official || (size === "bar" && V !== "A" && !o.wide))
  const label = s.n + (o.down ? ", offline" : "")
  return `<span class="bd ${V} at-${size} ${bare ? "bare" : ""}" role="img" aria-label="${label}">${size === "say" ? "" : glyph(s, PX[size])}${bare ? "" : `<span class="nm">${s.n}</span>`}${o.down ? '<span class="stt">offline</span>' : ""}</span>`
}

const TINT = [["#4352cf", "#5db3f2", "#33c2ae"], ["#8b6cf0", "#262c8a", "#ff8a6b"], ["#5db3f2", "#8b6cf0", "#4352cf"], ["#262c8a", "#5db3f2", "#ff8a6b"]]
const orb = (n) => {
  const [a, b, c] = TINT[n]
  return `<span class="orb" style="background:radial-gradient(circle at 26% 28%,${b},transparent 60%),radial-gradient(circle at 78% 72%,${c},transparent 50%),${a}"></span>`
}
const YOU = [
  { t: "Offline maps", s: "st", at: "10:42", l: "Which zoom levels should download by default?", n: 2 },
  { t: "Invoice template", s: "of", at: "10:31", l: "One tax line, or one for each item?", n: 1 },
  { t: "Spring bed layout", s: "gr", at: "10:12", l: "Raised beds along the fence, or by the shed?", n: 1 },
  { t: "Survey index", s: "no", at: "09:50", l: "Sort by place, or by date?", n: 1 },
]
const card = (x, i, o) => `<div class="card ${o.sel === x.t ? "sel" : ""}">${orb(i)}<div><div class="r1"><b>${x.t}</b><span class="m">${x.at}</span></div><p class="line">${x.l}</p><div class="ft"><span class="pill"><i class="dot"></i>${x.n} need${x.n > 1 ? "" : "s"} you</span>${badge(x.s, { down: (o.down || []).includes(x.s) })}</div></div></div>`
const cards = (o = {}) => `<div class="list">${YOU.map((x, i) => (o.hide === x.s ? "" : card(x, i, o))).join("")}</div>`
const h = (a, b, c = "") => `<h2 class="${c}">${a}${b ? ` <em>${b}</em>` : ""}</h2>`
const sb = '<div class="sb"><span>10:45</span><i></i></div>'
const phone = (x) => `<div class="phone ui">${sb}${x}<div class="home"></div></div>`
const bar = (y = 4, a = 3) => `<div class="bar"><div class="tabs"><span class="on">You <i>${y}</i></span><span>Agent <i>${a}</i></span></div><div class="go">${ic("pen", 22)}</div></div>`
const home = (body, over = "", y, a) => phone(`<div class="nav"><div class="gl">${ic("filter")}</div><div class="sp"></div><div class="gl"><span><b class="n">3</b></span><span>${dots}</span></div></div><div class="scr">${body}</div>${bar(y, a)}${over}`)
const sheet = (t, x) => `<div class="scrim"></div><div class="sheet tall"><p class="st">${t}</p>${x}</div>`
const warn = (icon, title, note, act) => `<div class="box"><div class="q">${ic(icon, 18)}<div><div class="wt">${title}</div><p class="m">${note}</p></div><span class="act">${act}</span></div></div>`
const say = (id, rest) => `${badge(id, { full: 1, size: "say" })}<b>${rest}</b>`
const H5 = () => h("4 need you.", "3 with agent.")

const F = {}
F.home = () => home(H5() + cards())

const op = (t, p) => `<div class="op"><i></i>${t}${p ? "<em>Agent’s pick</em>" : ""}</div>`
const head = (id, ses, o = {}) => `<div class="hd"><div class="a"><i class="dot"></i>Waiting on you${o.wide ? " · 10:12" : ""}</div><div class="b2">${badge(id, { size: "bar", ...o })}<span class="ses">${ses}</span></div></div>`
const nav = (id, ses) => `<div class="nav thr"><div class="gl">${ic("back")}</div>${head(id, ses)}<div class="gl"><span>${ic("back")}</span><span>${ic("fwd")}</span><span>${dots}</span></div></div>`
const BEDS = "<p>Two layouts are drawn. The fence gets sun until four, and the shed is nearer the tap.</p>"
F.thread = () => phone(`${nav("gr", "Garden plan")}<div class="scr">${h("Spring bed layout", "", "t")}<div class="body">${BEDS}</div><div class="bars"><p class="m">The same bar for the other servers</p>${nav("st", "Tile packer")}${nav("of", "Billing pages")}${nav("no", "Survey desk")}</div></div>`)

const ck = (y) => `<span class="ck ${y ? "y" : ""}">${y ? ic("yes", 15, 3) : ""}</span>`
const pick = (id, v, y) => `<div class="row nb">${ck(y)}<div>${badge(id, { size: "row", full: 1 })}</div><span class="m">${v}</span></div>`
const sess = (t, m, v) => `<div class="row nb">${ck(0)}<div><b>${t}</b><p class="m">${m}</p></div><span class="m">${v}</span></div>`
F.filter = () => home(H5() + cards(), sheet("Show", `<div class="sec"><h3>Servers</h3>${pick("st", "2 need you", 1)}${pick("of", "1 needs you")}${pick("gr", "1 needs you")}${pick("no", "1 needs you")}</div><div class="sec"><h3>Sessions <em>on Studio</em></h3>${sess("Tile packer", "field-maps · 2 threads", "2 need you")}${sess("Photo tidy", "albums · 1 thread", "")}</div><div class="btns"><span class="b w">Show 3 threads</span><span class="b w o">Show everything</span></div>`))

const chev = () => `<span class="v">${ic("fwd", 14, 2.4)}</span>`
const srow = (id, m, v) => `<div class="row"><div>${badge(id, { size: "row", full: 1 })}<p class="m und ${V}">${m}</p></div>${v || chev()}</div>`
const set = (title, body) => phone(`<div class="nav"><div class="gl">${ic("back")}</div></div><div class="title">${title}</div><div class="scr" style="gap:26px">${body}</div>`)
const row = (b, m, v = "", c = "") => `<div class="row ${c}"><div><b>${b}</b>${m ? `<p class="m">${m}</p>` : ""}</div>${v}</div>`
const sw = (y) => `<span class="sw ${y ? "y" : ""}"></span>`
F.settings = () => set("Settings", `${h("Notifications are on.", "Quiet from 22:00.", "l")}<div class="sec"><h3>Servers</h3>${srow("of", "Connected")}${srow("st", "Connected")}${srow("gr", "Offline since 10:43")}${srow("no", "Sign-in ended", '<span class="act">Sign in</span>')}<div class="row"><div><b style="font-weight:600">Add a server</b></div>${ic("plus")}</div></div><div class="sec"><h3>Quiet hours <em>on every server</em></h3>${row("Every night", "22:00 to 07:00", chev())}</div>`)
const syms = () => `<div class="fld"><div>Symbol</div><div class="syms">${["hammer", "house", "briefcase", "leaf", "book", "laptop", "terminal", "cloud"].map((n, i) => `<i class="${i ? "" : "y"}">${ic(n, 20, 1.9)}</i>`).join("")}</div></div>`
F.rename = () => set("Studio", `<div class="nmf"><div class="fld"><div>Name</div><span class="f">${glyph(SV.st, 18)}<u>Studio</u><i class="car"></i><i class="clr">${ic("x", 12, 3)}</i></span><p class="m">Shown on this iPhone and in its notifications. Empty goes back to the name from the address.</p></div>${V === "B" ? syms() : ""}</div><div class="sec">${row("Address", "studio.example.net")}${row("Connected", "Your own, no sign-in")}</div><div class="sec"><h3>Notify me when</h3>${row("An agent needs you", "At most every 30 minutes", sw(1))}${row("A thread finishes", "", sw(0))}</div>`)

const to = (ses, id, dir) => `<div class="to"><span style="color:var(--mut)">To</span><div><b>${ses}</b><div class="meta">${badge(id, { full: 1 })}<span class="rest">· ${dir}</span></div></div><span class="act">Change</span></div>`
F.start = () => home(H5() + cards(), sheet("Start a thread", `${to("Garden plan", "gr", "allotment")}<p class="typed">Compare the two bed layouts for shade in April.</p><div class="tl">${ic("pic", 22)}${ic("mic", 22)}<span class="b">Start</span></div>`))
const s2 = (t, id, m) => `<div class="row"><div><b>${t}</b><div class="meta">${id ? `${badge(id, { full: 1 })}<span class="rest">· ${m}</span>` : `<span class="rest">${m}</span>`}</div></div></div>`
const gh = (id) => `<div class="gh2">${badge(id, { size: "row", full: 1 })}</div>`
F.pick = () => home(cards(), sheet("Choose a session", `<div class="srch">Search sessions or projects</div><div class="sec"><h3>Recent</h3>${s2("Tile packer", "st", "3 min ago")}${s2("Garden plan", "gr", "1 h ago")}</div><div class="sec">${gh("st")}${s2("Tile packer", "", "field-maps · 3 min ago")}${s2("Photo tidy", "", "albums · 2 h ago")}</div><div class="sec">${gh("gr")}${s2("Garden plan", "", "allotment · 1 h ago")}</div><div class="sec">${gh("of")}<p class="m">You cannot start threads here from the app yet.</p></div>`))

F.trouble = () => home(h("3 need you.", "2 with agent.") + `<div class="list">${warn("off", say("gr", "is offline"), "Is your tailnet on? Showing 10:43.", "Retry")}${warn("key", say("no", "signed out"), "Its threads are hidden.", "Sign in")}</div>${cards({ down: ["gr"], hide: "no" })}`, "", 3, 2)
F.alloff = () => home(H5() + warn("off", "<b>4 servers are offline</b>", "Check the network. Showing 10:43.", "Retry") + cards({ down: ["st", "of", "gr", "no"] }))

F.pad = () => `<div class="pad ui"><div class="sb"><span>10:45 Tue 22 Dec</span><i></i></div><div class="side"><div class="nav"><div class="gl">${ic("side")}</div><div class="sp"></div><div class="gl">${ic("filter")}</div><div class="gl">${ic("bell")}</div><div class="gl">${dots}</div></div><div class="in">${h("4 need you.", "3 with agent.", "s")}${cards({ sel: "Spring bed layout", down: ["no"] })}</div>${bar()}</div><div class="pane"><div class="nav">${head("gr", "Garden plan · allotment", { wide: 1 })}<div class="gl">${ic("back")}</div><div class="gl">${ic("fwd")}</div><div class="gl">${dots}</div></div><div class="col">${h("Spring bed layout", "", "t")}${BEDS}<div class="ask"><p class="m">Question for you</p><q>Raised beds along the fence, or by the shed?</q>${op("Along the fence", 1)}${op("By the shed")}</div></div></div></div>`
