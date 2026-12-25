// Every screen once. Invented servers and threads.
const ST = "Studio", WS = "Workshop", OF = "Official server"
const ic = (d, s = 20, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const dots = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
const OFFP = '<path d="M3 3l18 18M5 12.5a10 10 0 0 1 4-2.3M19 12.5a10 10 0 0 0-5-2.7M8.5 16a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4-2.4M22 8.8A15 15 0 0 0 11 5M12 19.5h.01"/>'
const I = {
  filter: ic('<path d="M3 7h18M6.5 12h11M10 17h4"/>'), back: ic('<path d="m15 5-7 7 7 7"/>'), fwd: ic('<path d="m9 5 7 7-7 7"/>'),
  chev: ic('<path d="m9 6 6 6-6 6"/>', 14, 2.4), off: ic(OFFP, 18), offs: ic(OFFP, 13),
  key: ic('<circle cx="8" cy="9" r="4.5"/><path d="M11.5 12 19 19.5M16 16.5l2.5-2.5"/>', 18),
  srv: ic('<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.5h.01M8 16.5h.01"/>', 13),
  pen: ic('<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.5 3.5a2 2 0 0 1 2.8 2.8L13 14.5 9.5 15l.5-3.5z"/>', 22),
  clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 15), box: ic('<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>', 15),
  yes: ic('<path d="m5 12 5 5 9-10"/>', 15, 3), plus: ic('<path d="M12 5v14M5 12h14"/>', 20),
  pic: ic('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>', 22),
  mic: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', 22),
  side: ic('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>'), bell: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>'),
  cal: ic('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
}
const TINT = [["#4352cf", "#5db3f2", "#33c2ae"], ["#8b6cf0", "#262c8a", "#ff8a6b"], ["#5db3f2", "#8b6cf0", "#4352cf"], ["#262c8a", "#5db3f2", "#ff8a6b"]]
const orb = (n, badge) => {
  const [a, b, c] = TINT[n % 4]
  return `<span class="orb" style="background:radial-gradient(circle at 26% 28%,${b},transparent 60%),radial-gradient(circle at 78% 72%,${c},transparent 50%),${a}">${badge ? `<span class="bdg">${badge}</span>` : ""}</span>`
}

const YOU = [
  { t: "Offline maps", s: ST, at: "10:42", l: "Which zoom levels should download by default?", n: 2, o: 0 },
  { t: "Invoice template", s: OF, at: "10:31", l: "One tax line, or one for each item?", n: 1, o: 1 },
  { t: "Spring bed layout", s: WS, at: "10:12", l: "Raised beds along the fence, or by the shed?", n: 1, o: 2 },
  { t: "Album check", s: ST, at: "09:50", l: "38 duplicates found. Keep the newest of each?", n: 1, o: 3 },
]
const AGENT = [
  { t: "Trail names", s: ST, at: "10:38", l: "Adding the second language to the labels.", o: 2 },
  { t: "Seat chart", s: OF, at: "10:20", l: "Checking the balcony rows against the plan.", o: 3 },
  { t: "Rain log", s: WS, at: "09:41", l: "Reading last year’s notes into one table.", o: 1 },
]
// label: "text" names the server on the card, "badge" on the orb, nothing leaves it out.
const card = (x, o = {}) => {
  const down = (o.down || []).includes(x.s)
  const srv = o.label === "text" ? `<span class="srv">${down ? I.offs : I.srv}${x.s}${down ? ", offline" : ""}</span>` : ""
  const need = x.n ? `<span class="pill"><i class="dot"></i>${x.n} need${x.n > 1 ? "" : "s"} you</span>` : ""
  return `<div class="card ${o.sel === x.t ? "sel" : ""}">${orb(x.o, o.label === "badge" ? x.s[0] : "")}<div><div class="r1"><b>${x.t}</b><span class="m">${x.at}</span></div><p class="line">${x.l}</p>${need || srv ? `<div class="ft">${need}${srv}</div>` : ""}</div></div>`
}
const cards = (a, o) => `<div class="list">${a.map((x) => card(x, o)).join("")}</div>`
const h = (a, b, c = "") => `<h2 class="${c}">${a}${b ? ` <em>${b}</em>` : ""}</h2>`
const warn = (icon, t, s, a) => `<div class="box"><div class="q">${icon}<div><b>${t}</b><p class="m">${s}</p></div><span class="act">${a}</span></div></div>`
const foot = (a = 2, b = 3) => `<div class="foot"><span>${I.clock}Snoozed ${a}</span><span>${I.box}Archived ${b}</span></div>`
const bar = (agent, y, a) => `<div class="bar"><div class="tabs"><span class="${agent ? "" : "on"}">You <i>${y}</i></span><span class="${agent ? "on" : ""}">Agent <i>${a}</i></span></div><div class="go">${I.pen}</div></div>`
const sb = '<div class="sb"><span>10:45</span><i></i></div>'
const phone = (x) => `<div class="phone ui">${sb}${x}<div class="home"></div></div>`
const topNav = (o) => `<div class="nav"><div class="gl ${o.on ? "on" : ""}">${o.left || I.filter}</div><div class="sp"></div><div class="gl"><span><b class="n">3</b></span><span>${dots}</span></div></div>`
const home = (o) => phone(`${topNav(o)}<div class="scr">${o.body}</div>${o.bar || ""}${o.over || ""}`)
const of = (s) => YOU.filter((x) => x.s === s)
const muted = (t) => `<p style="color:var(--mut)">${t}</p>`

const S = {}
// ---- 1. One list
const T = { label: "text" }
const H4 = h("4 need you.", "3 with agent.")
S["1-you"] = () => home({ body: H4 + cards(YOU, T) + foot(), bar: bar(0, 4, 3) })
S["1-agent"] = () => home({ body: H4 + cards(AGENT, T) + foot(), bar: bar(1, 4, 3) })
S["1-one-server"] = () => home({ body: h("2 need you.", "1 with agent.") + cards(of(ST)) + foot(1, 2), bar: bar(0, 2, 1) })
S["1-offline"] = () => home({ body: H4 + warn(I.off, "2 servers are offline", "Is your tailnet on? Showing 10:43.", "Retry") + cards(YOU, { ...T, down: [ST, WS] }), bar: bar(0, 4, 3) })
S["1-signed-out"] = () => home({ body: h("3 need you.", "2 with agent.") + warn(I.key, "Your sign-in ended", "Official server. Its threads are hidden.", "Sign in") + cards(YOU.filter((x) => x.s !== OF), T) + foot(), bar: bar(0, 3, 2) })
const pick = (t, m, v, y) => `<div class="row" style="border:0;min-height:54px"><span class="ck ${y ? "y" : ""}">${y ? I.yes : ""}</span><div><b>${t}</b><p class="m">${m}</p></div><span class="m">${v}</span></div>`
S["1-filter"] = () => home({ body: H4 + cards(YOU, T), over: `<div class="scrim"></div><div class="sheet tall"><p class="st">Show</p>
<div class="sec"><h3>Servers</h3>${pick(ST, "3 threads", "2 need you", 1)}${pick(WS, "2 threads", "1 needs you")}${pick(OF, "2 threads", "1 needs you")}</div>
<div class="sec"><h3>Sessions <em>on Studio</em></h3>${pick("Tile packer", "field-maps · 2 threads", "1 needs you")}${pick("Photo tidy", "albums · 1 thread", "1 needs you")}</div>
<div style="display:grid;gap:10px;margin-top:8px"><span class="b w">Show 3 threads</span><span class="b w o">Show everything</span></div></div>` })
S["1-filtered"] = () => home({ on: 1, body: h("2 need you here.", "1 with agent.") + `<div style="display:flex;align-items:center;height:32px;margin:-6px 0"><span class="sp">Studio only</span><span class="act">Clear</span></div>` + cards(of(ST)) + muted("2 more need you on other servers") + foot(1, 2), bar: bar(0, 2, 1) })

const op = (t, p, y) => `<div class="op"><i class="${y ? "y" : ""}"></i>${t}${p ? "<em>Agent’s pick</em>" : ""}</div>`
const page = (o) => phone(`<div class="nav"><div class="gl">${I.back}</div><div class="hd"><div class="a"><i class="dot"></i>Waiting on you</div><div class="b"><b>${o.s}</b> · ${o.ses}</div></div><div class="gl"><span class="${o.first ? "off" : ""}">${I.back}</span><span>${I.fwd}</span><span>${dots}</span></div></div><div class="scr">${h(o.t, "", "t")}<div class="body">${o.body}</div></div>${o.over}`)
const dock = (n, c = "c") => `<div class="dock">Reply to the agent…<div>${I.pic}${I.mic}<span class="b ${c}">${n}</span></div></div>`
const MAPS = "<p>Maps now download for each trail. Zoom 10 to 14 is enough to follow a path and takes about 40 MB.</p>"
const maps = `${MAPS}<div class="ask"><p class="m">Question 1 of 2</p><q>Which zoom levels should download by default?</q>${op("Zoom 10 to 14", 1)}${op("Zoom 10 to 16")}${op("Ask each time")}</div>`
S["1-thread"] = () => page({ t: "Offline maps", ses: "Tile packer", s: ST, first: 1, body: maps, over: dock("Answer 2") })
S["1-next"] = () => page({ t: "Invoice template", ses: "Billing pages", s: "Official", body: `<p>The new template prints on one page. The tax can be one total, or a line under each item.</p><div class="ask"><p class="m">Question for you</p><q>One tax line, or one for each item?</q>${op("One line at the end", 1)}${op("One for each item")}</div>`, over: dock("Answer 1") })
S["1-unsent"] = () => page({ t: "Offline maps", ses: "Tile packer", s: ST, first: 1, body: `${warn(I.off, "Studio is offline", "This page is from 10:43.", "Retry")}${MAPS}<div class="ask"><p class="m">Your answer, not sent yet</p><q>Which zoom levels should download by default?</q>${op("Zoom 10 to 14", 0, 1)}<div class="kept"><p class="m">Kept on this iPhone. It is sent when Studio is back.</p><p class="act"><span>Try now</span><span>Edit</span></p></div></div>`, over: dock("Send", "") })

const start = (ses, sub, text) => `<div class="scrim"></div><div class="sheet tall"><p class="st">Start a thread</p><div class="to"><span style="color:var(--mut)">To</span><div><b>${ses}</b><p class="m">${sub}</p></div><span class="act">Change</span></div><p style="font-size:17px;line-height:25px;min-height:150px">${text}</p><div style="display:flex;align-items:center;gap:20px">${I.pic}${I.mic}<span class="b" style="margin-left:auto">Start</span></div></div>`
S["1-start"] = () => home({ body: H4 + cards(YOU, T), over: start("Tile packer", "Studio · field-maps · last used", "Try a smaller pack for the coast trails and tell me how long the download takes.") })
const sess = (t, m) => `<div class="row" style="min-height:54px"><div><b>${t}</b><p class="m">${m}</p></div></div>`
S["1-start-pick"] = () => home({ body: H4 + cards(YOU, T), over: `<div class="scrim"></div><div class="sheet tall"><p class="st">Choose a session</p><div class="fld"><span style="height:46px;line-height:44px;font-size:15px;color:var(--mut)">Search sessions or projects</span></div>
<div class="sec"><h3>Recent</h3>${sess("Tile packer", "Studio · 3 min ago")}${sess("Garden plan", "Workshop · 1 h ago")}</div>
<div class="sec"><h3>Studio</h3>${sess("Tile packer", "field-maps · 3 min ago")}${sess("Photo tidy", "albums · 2 h ago")}</div>
<div class="sec"><h3>Workshop</h3>${sess("Garden plan", "allotment · 1 h ago")}</div>
<div class="sec"><h3>Official server</h3><p class="m">You cannot start threads here from the app yet.</p></div></div>` })

// ---- 2. A section for each server
const go = `<span class="act" style="color:var(--mut)">${I.chev}</span>`
const grp = (n, c, body, right = go) => `<div class="grp"><div class="gh"><h3>${n} <em>${c}</em></h3>${right}</div>${body}</div>`
S["2-you"] = () => home({ body: H4 + grp(ST, 2, cards(of(ST))) + grp(OF, 1, cards(of(OF))) + grp(WS, 1, cards(of(WS))), bar: bar(0, 4, 3) })
S["2-trouble"] = () => home({ body: h("3 need you.", "2 with agent.") + grp(ST, "offline, 10:43", cards(of(ST)), '<span class="act">Retry</span>') + grp(OF, "sign-in ended", muted("Its threads are hidden until you sign in."), '<span class="act">Sign in</span>') + grp(WS, 1, cards(of(WS))), bar: bar(0, 3, 2) })
S["2-one"] = () => home({ left: I.back, body: h("Studio.", "2 need you.") + cards(of(ST)) + foot(1, 2), bar: bar(0, 2, 1) })
S["2-start"] = () => home({ body: H4 + grp(ST, 2, cards(of(ST))) + grp(OF, 1, cards(of(OF))), over: `<div class="scrim"></div><div class="sheet">${h("Start on which server?", "", "l")}<div>
<div class="row"><div><b>Studio</b><p class="m">4 sessions, last used</p></div><span class="v">${I.chev}</span></div><div class="row"><div><b>Workshop</b><p class="m">2 sessions</p></div><span class="v">${I.chev}</span></div><div class="row no"><div><b>Official server</b><p class="m">Not from the app yet</p></div></div></div></div>` })

// ---- 3. A switcher
const chips = (on, a) => `<div class="chips">${a.map(([n, c, i]) => `<span class="${n === on ? "on" : ""}">${i || ""}${n}${c === "" ? "" : ` <i>${c}</i>`}</span>`).join("")}</div>`
const CH = [["All", 4], [ST, 2], [WS, 1], ["Official", 1]]
S["3-all"] = () => home({ body: chips("All", CH) + H4 + cards(YOU, { label: "badge" }), bar: bar(0, 4, 3) })
S["3-one"] = () => home({ body: chips(ST, CH) + h("2 need you.", "1 with agent.") + cards(of(ST)) + foot(1, 2), bar: bar(0, 2, 1) })
S["3-trouble"] = () => home({ body: chips(ST, [["All", 3], [ST, 2, I.off], [WS, 1], ["Official", "", I.key]]) + h("2 need you.", "1 with agent.") + warn(I.off, "Studio is offline", "Is your tailnet on? Showing 10:43.", "Retry") + cards(of(ST)), bar: bar(0, 2, 1) })
S["3-start"] = () => home({ body: chips(WS, CH) + h("1 needs you.", "1 with agent.") + cards(of(WS)), over: start("Garden plan", "Workshop · allotment", "Compare the two bed layouts for shade in April.") })

// ---- Managing servers, the same in all three
const set = (title, body, over = "") => phone(`<div class="nav"><div class="gl">${I.back}</div></div><div class="title">${title}</div><div class="scr" style="gap:26px">${body}</div>${over}`)
const row = (b, m, v = "", c = "") => `<div class="row ${c}"><div><b>${b}</b>${m ? `<p class="m">${m}</p>` : ""}</div>${v}</div>`
const val = (t = "") => `<span class="v">${t}${I.chev}</span>`
const sw = (y) => `<span class="sw ${y ? "y" : ""}"></span>`
const settings = `${h("Notifications are on.", "Quiet from 22:00.", "l")}
<div class="sec"><h3>Servers</h3>${row(ST, "Connected", val())}${row(WS, "Offline since 10:43", val())}${row(OF, "Sign-in ended", '<span class="act">Sign in</span>')}<div class="row"><div><b style="font-weight:600">Add a server</b></div>${I.plus}</div></div>
<div class="sec"><h3>Quiet hours <em>on every server</em></h3>${row("Every night", "22:00 to 07:00", val())}${row("Pause", "Workshop is told when it is back", val("Off"))}</div>
<div class="sec"><h3>This iPhone</h3>${row("Notifications", "Allowed by iOS", sw(1))}</div>`
S["s-settings"] = () => set("Settings", settings)
const detail = `<div class="sec">${row("Name", "", val(ST))}${row("studio.example.net", "Your own, no sign-in. Connected.")}</div>
<div class="sec"><h3>Notify me when</h3>${row("An agent needs you", "At most every 30 minutes", sw(1))}${row("A thread finishes", "", sw(0))}${row("Test notification", "", '<span class="act">Send</span>')}</div>
<div class="sec"><h3>On this server</h3>${row("Tidy up", "Archives finished threads", val())}${row("Dictation", "OpenAI key saved", val())}${row("Remove server", "", "", "bad")}</div>`
S["s-server"] = () => set(ST, detail)
S["s-remove"] = () => set(ST, detail, `<div class="scrim"></div><div class="sheet">${h("Remove Studio?", "", "l")}${muted("Its threads stay on the server. This iPhone forgets the address and gets no more notifications from it.")}<p><b style="font-weight:600">1 answer was never sent.</b> It will be deleted.</p><span class="b w">Remove server</span><span class="b w o">Keep it</span></div>`)
const add = (body, btn) => phone(`<div class="nav"><div class="gl">${I.back}</div></div><div class="scr" style="padding:22px 24px 0;gap:22px">${body}</div><div style="position:absolute;inset:auto 24px 44px;display:grid;gap:10px">${btn}</div>`)
S["s-add"] = () => add(`${h("Add a server.", "The others stay.", "t")}<div class="fld">Server address<span class="f">workshop.example.net</span></div><div>${row("On your own computer", "Over your tailnet or local network. No sign-in.")}${row("On your own Cloudflare", "You sign in with your email.")}</div>`, '<span class="b w">Connect</span>')
S["s-name"] = () => add(`${h("Found your server.", "What do you call it?", "t")}<div class="fld">Name<span class="f">Workshop</span><p class="m" style="font-weight:400">Shown on its threads and notifications.</p></div><div style="border:1px solid var(--bds);border-radius:18px;padding:16px"><b style="font-weight:600">workshop.example.net</b><p style="color:var(--mut);margin-top:4px">It has no sign-in. Anyone who can reach this address can read your threads and answer for you. Keep it on a private network.</p></div><div class="row" style="border:0;margin-top:-8px"><div><b>Notifications from this server</b></div>${sw(1)}</div>`, '<span class="b w">Add server</span><span class="b w o">Use another address</span>')
S["s-lock"] = () => `<div class="phone ui lock">${sb}<div class="day">Tuesday 22 December</div><div class="clk">10:45</div><div class="ntf"><div>${orb(0)}<p><b>Workshop</b>1 thread needs you</p><span class="m">now</span></div><div>${orb(0)}<p><b>Studio</b>2 threads need you</p><span class="m">3 min ago</span></div></div><div class="home"></div></div>`

// ---- iPad, one list
const pad = (side, pane, y = 4, a = 3) => `<div class="pad ui"><div class="sb"><span>10:45 Tue 22 Dec</span><i></i></div><div class="side"><div class="nav"><div class="gl">${I.side}</div><div class="sp"></div><div class="gl">${I.filter}</div><div class="gl">${I.bell}</div><div class="gl">${dots}</div></div><div class="in">${side}</div>${bar(0, y, a)}</div><div class="pane">${pane}</div></div>`
const today = (on) => `<div class="today ${on ? "on" : ""}">${I.cal}Today</div>`
const list = (o = {}, box = "") => h("4 need you.", "3 with agent.", "s") + box + cards(YOU, { ...T, ...o })
S["p-thread"] = () => pad(today(0) + list({ sel: "Offline maps" }), `<div class="nav"><div class="hd"><div class="a"><i class="dot"></i>Waiting on you · 10:42</div><div class="b"><b>Studio</b> · Tile packer · field-maps</div></div><div class="gl off">${I.back}</div><div class="gl">${I.fwd}</div><div class="gl">${dots}</div></div><div class="col">${h("Offline maps", "", "t")}${maps}</div><div class="dock">Reply to the agent…<div>${I.pic}${I.mic}<span class="b c">Answer 2</span></div></div>`)
const td = (at, c, t, m) => `<div class="td"><span class="m">${at}</span><i class="dot" style="background:${c}"></i><div><p>${t}</p><p class="m">${m}</p></div></div>`
S["p-offline"] = () => pad(today(1) + list({ down: [ST, WS] }, warn(I.off, "2 servers are offline", "Is your tailnet on? Showing 10:43.", "Retry")), `<div class="nav"></div><div class="col">${H4}<div class="sec" style="margin-top:14px"><h3>Today</h3>${td("10:42", "var(--ag)", "Maps now download for each trail.", "Offline maps · Studio, offline")}${td("10:31", "var(--ag)", "The invoice prints on one page.", "Invoice template · Official server")}${td("10:20", "#aaa59e", "The balcony rows match the plan so far.", "Seat chart · Official server")}${td("10:12", "var(--ag)", "Two bed layouts are drawn.", "Spring bed layout · Workshop, offline")}${td("09:50", "var(--ag)", "The scan found 38 duplicates.", "Album check · Studio, offline")}</div><div class="sec"><h3>Coming back</h3><div class="td"><div><p>Bike route survey</p><p class="m">Tomorrow 08:00 · Studio, offline</p></div></div></div></div>`)
S["p-settings"] = () => pad(today(0) + h("3 need you.", "2 with agent.", "s") + cards(YOU.filter((x) => x.s !== OF), { ...T, down: [WS] }), `<div class="nav"><div class="gl">${I.back}</div><div class="sp" style="text-align:center;font-weight:600;font-size:16px">Settings</div><div style="width:44px"></div></div><div class="col" style="gap:26px">${settings.replaceAll("iPhone", "iPad")}</div>`, 3, 2)
