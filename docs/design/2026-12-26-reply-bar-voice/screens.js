// The one-row reply bar in every state, and the voice flow. All content is invented.
const svg = (d, s, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const P = {
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/>',
  off: '<path d="M9 9v2.5a3 3 0 0 0 5.1 2.1M15 10.5v-5a3 3 0 0 0-5.9-.7M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.800M12 18v3.5M8.5 21.5h7M3 3l18 18"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor"/>',
  up: '<path d="M12 20V4.5M5.5 11 12 4.5l6.5 6.5"/>', down: '<path d="M12 4v15.5M5.5 13l6.5 6.5 6.5-6.5"/>',
  fwd: '<path d="m9 5 7 7-7 7"/>', back: '<path d="m15 5-7 7 7 7"/>',
  pic: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  cam: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  side: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
}
const ic = (n, s = 22, w) => svg(P[n], s, w)
const dots = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
const SPIN = '<span class="spin"></span>'

// Buttons. `a` is what the live phone does on a tap.
const t = (i, label, a = "", c = "") => `<button class="tb ${c}" aria-label="${label}" data-a="${a}">${i === "spin" ? SPIN : ic(i, 22, 1.9)}</button>`
const arr = (label, a = "", o = {}) => `<button class="arr ${o.no ? "no" : ""}" aria-label="${label}" data-a="${a}">${o.spin ? SPIN : ic("up", 20, 2.2)}</button>`
const pill = (words, i, a = "", c = "") => `<button class="b ${c}" data-a="${a}">${words}${i ? ic(i, 15, 2.4) : ""}</button>`
const ph = (w = "Reply…") => `<div class="fd ph">${w}</div>`
const CAR = '<span class="car"></span>'
const fd = (w, c = "") => `<div class="fd ${c}"><div>${w}</div></div>`
const plus = () => t("plus", "Add a picture", "menu")
const mic = () => t("mic", "Dictate", "rec")
const X = () => t("x", "Discard recording", "rest", "g")
const STOP = () => t("stop", "Stop and write the text", "stop", "g")
const ln = (w, act = "", c = "") => `<div class="ln ${c}"><span>${w}</span>${act}</div>`
const lk = (w, a = "") => `<b data-a="${a}">${w}</b>`
const wave = (old) => `<div class="wv ${old ? "old" : ""}">${Array.from({ length: 110 }, (_, i) => `<i style="height:${Math.round(4 + 24 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.43 + 0.6)))}px"></i>`).join("")}</div>`
const say = (w) => `<div class="say">${w}</div>`
const clk = (w) => `<span class="clk">${w}</span>`
// One word, a count and a sign. `label` is what VoiceOver reads.
const act = (word, n, i, label, a = "", c = "") => `<button class="b ${c}" aria-label="${label}" data-a="${a}">${word}${n ? `<em>${n}</em>` : ""}${ic(i, 15, 2.4)}</button>`
const send = (n, label) => act("Send", n, "up", label, "send")
const next = (n) => act("Next", n, "fwd", n ? `Next thread, ${n} need you` : "Next question", "", "c")
const also = (n, i, label) => `<button class="b o" aria-label="${label}">${n}${ic(i, 15, 2.4)}</button>`
const rb = (row, o = {}) => `<div class="rb ${o.cm ? "cm" : ""}">${o.top || ""}<div class="rw">${row}</div></div>`
const menu = `<div class="menu"><div>${ic("pic", 20)}Photo library</div><div>${ic("cam", 20)}Take a photo</div></div>`

const SAID = "Looks good. Please order fifty extra copies for the visitor centre."
const NOTE = "Say how long the detour is, and mark the car park by the footbridge."
const LONG = "Looks good. Two small things: the car park symbol is hard to see on the green, and the trail names need more space."
const MORE = " The print shop closes on Friday, so please send the files before noon. Then ask for a paper proof of the back page."
const WITH = ln("Goes with your 1 answer")
const quote = (more = "", busy) => ({ cm: 1, top: `<div class="qt"><span>“The river loop now ends at the footbridge…”</span>${busy ? "" : t("x", "Close the comment box")}</div>${more}` })
const th = (c, w = "") => `<div class="th ${c}">${w || `<em>${ic("x", 11, 2.6)}</em>`}</div>`
const kept = () => X() + wave(1) + clk("0:09") + pill("Try again", "", "go")

// Every bar.
const B = {
  empty: () => rb(plus() + ph() + mic() + act("Answer", 2, "down", "Answer 2 questions", "", "c")),
  open1: () => rb(plus() + ph() + mic() + act("Answer", 1, "down", "Answer 1 question", "", "c")),
  afterAsk: () => rb(plus() + ph() + mic() + also(1, "down", "Answer 1") + next(2)),
  one: () => rb(plus() + ph() + mic() + send(1, "Send 1 answer")),
  step: () => rb(plus() + ph() + mic() + also(2, "up", "Send 2 answers") + next()),
  many: () => rb(plus() + ph() + mic() + send(5, "Send 3 answers and 2 comments"), { top: ln("3 answers and 2 comments", lk("See comments")) }),
  after: () => rb(plus() + ph() + mic() + next(2)),
  typing: () => rb(plus() + fd(`Looks good${CAR}`) + mic() + arr("Send your reply and 1 answer"), { top: WITH }),
  multi: () => rb(plus() + fd(LONG + CAR) + mic() + arr("Send your reply")),
  six: () => rb(plus() + fd(LONG + MORE + CAR, "max") + mic() + arr("Send your reply")),
  pics: () => rb(plus() + ph("Message…") + mic() + arr("Send 2 pictures"), { top: `<div class="ths">${th("p1")}${th("p2")}</div>` }),
  upl: () => rb(plus() + fd(`Is this the right gate?${CAR}`) + mic() + arr("Send your reply", "", { no: 1 }), { top: `<div class="ths">${th("p1")}${th("w", "Uploading…")}</div>` }),
  hosted: () => rb(`<div style="width:8px"></div>${ph()}${send(1, "Send 1 answer")}`),
  rec: (s = "0:09") => rb(X() + wave() + clk(s) + STOP() + arr("Stop and send", "go"), { top: WITH }),
  recDraft: () => rb(X() + wave() + clk("0:04") + STOP() + arr("Stop and send"), { top: '<div class="dr">Looks good.</div>' }),
  recEnd: () => rb(X() + wave() + clk("4:18") + STOP() + arr("Stop and send"), { top: ln("42 s left. Then it stops and becomes text.") }),
  write: () => rb(X() + say("Writing it down…") + t("spin", "Writing") + arr("Send", "", { no: 1 }), { top: WITH }),
  writeSend: () => rb(X() + say("Writing, then sending…") + arr("Sending", "", { spin: 1 }), { top: WITH }),
  ready: () => rb(plus() + fd(`<span class="nw">${SAID}</span>`) + mic() + arr("Send your reply and 1 answer", "send"), { top: ln("Check the words, then send", lk("Undo", "rest")) }),
  edit: () => rb(plus() + fd(SAID.replace("fifty", `sixty${CAR}`)) + mic() + arr("Send your reply and 1 answer"), { top: WITH }),
  failed: () => rb(kept(), { top: ln("Could not turn this into text. Your recording is kept.", "", "bad two") }),
  silent: () => rb(kept(), { top: ln("No words were heard. Your recording is kept.", "", "bad two") }),
  offline: () => rb(kept(), { top: ln("You are offline. Your recording is kept and becomes text when you are back.", "", "two") }),
  denied: () => rb(plus() + ph() + t("off", "Microphone is off", "", "dim") + send(1, "Send 1 answer"), { top: ln("The microphone is off for this app. The keyboard’s own mic key still works.", lk("Open Settings"), "two") }),
  nokey: () => rb(plus() + ph() + t("off", "Dictation is not set up", "", "dim") + send(1, "Send 1 answer"), { top: ln("This server cannot write speech down yet. It needs a voice key.", lk("Add a key"), "two") }),
  // The comment box.
  cBox: () => rb(plus() + `<div class="fd ph">${CAR}Your comment…</div>` + mic() + pill("Add", "", "", "no"), quote()),
  cRec: () => rb(X() + wave() + clk("0:06") + STOP() + pill("Add"), quote("", 1)),
  cWrite: () => rb(X() + say("Writing it down…") + t("spin", "Writing") + pill("Add", "", "", "no"), quote("", 1)),
  cReady: () => rb(plus() + fd(`<span class="nw">${NOTE}</span>`) + mic() + pill("Add"), quote(ln("Check the words, then add", lk("Undo")))),
  sendC: () => rb(plus() + ph() + mic() + send(1, "Send 1 comment")),
}
const snack = (w) => `<div class="sn"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-width="2" opacity=".3"/><path d="M12 2a10 10 0 1 1-9.5 7" stroke-width="2"/><path d="m8 12.5 2.700 2.700L16 9.8" stroke-width="2.2"/></svg>${w}<button data-a="undo">Undo</button></div>`

// The page.
const nav = (s = "Waiting on you", quiet) => `<div class="nav"><div class="gl">${ic("back", 20)}</div><div class="hd"><div class="a" ${quiet ? 'style="color:var(--ink)"' : ""}><i class="dot" ${quiet ? 'style="background:var(--ink)"' : ""}></i>${s}</div><div class="b">Print files · trail-maps</div></div><div class="gl"><span>${ic("back", 20)}</span><span>${ic("fwd", 20)}</span><span>${dots}</span></div></div>`
const AGENT = nav("With agent", 1)
const T1 = '<h2 class="t">Trail map reprint</h2>'
const P0 = "<p>The new map covers all six trails. The print shop needs the final files by 14 January.</p>"
const PX = "The river loop now ends at the footbridge, because the old ford is closed until spring."
const P2 = "<p>The legend moves to the back, so the map itself can be larger.</p>"
const H3 = "<h3>What changed on the map</h3>"
const op = (w, y) => `<div class="op"><i class="${y ? "y" : ""}"></i>${w}</div>`
const ask = (y) => `<div class="ask" style="margin-top:0;margin-bottom:0"><q>Which paper should we print on?</q>${op("Waterproof", y)}${op("Recycled")}</div>`
const W = "<h3>What is ready</h3><p>The trail lines are drawn and checked. Two trails have new names, and one starts at a new gate.</p><p>The photos for the cover are picked.</p>"
const page = `${T1}${P0}${W}${ask(1)}${H3}<p>${PX}</p>${P2}`
const picked = `${T1}${P0}${W}${ask()}${H3}<p class="piece">${PX}</p>`
const noted = (x) => `${T1}${P0}${W}${ask()}${H3}<p>${PX}</p>${x}${P2}`
const YOU = '<div class="m"><b>You</b> Pending</div>'
const pWrite = `<div class="pend">${YOU}<div class="rowx">${say("Writing it down…")}<span class="m">0:06</span></div></div>`
const pReady = `<div class="pend">${YOU}<p>${NOTE}</p><div class="act"><span>Edit</span><span>Remove</span></div></div>`
const pBad = `<div class="pend">${YOU}<p class="badp">Could not turn this into text. Your recording is kept.</p><div class="act"><span>Try again</span><span>Type it</span><span>Remove</span></div></div>`
const sentCard = (lines, o = {}) => `<div class="sc"><h2>${o.t || "Sent."} <em>${o.r || "With the agent."}</em></h2>${lines.map(([a, b]) => `<div class="l"><span>${a}</span><div>${b}</div></div>`).join("")}${o.more || ""}</div><div class="fold">Show the page as you sent it · 6 blocks</div>`
const REPLY = [["Answer", "Waterproof"], ["Reply", SAID]]
const NOTED = [["Comment", NOTE]]
const UNSENT = { t: "Not sent yet.", r: "No connection.", more: '<p class="m" style="margin-top:12px">It goes by itself when you are back online.</p><div class="btn"><span class="b">Try now</span><span class="b o">Edit</span></div>' }
const ALERT = '<div class="scrim" style="z-index:7"></div><div class="alert"><b>“Threadwrangler” would like to use the microphone</b><p>It records only while you dictate, to turn your words into text.</p><div><span>Don’t Allow</span><span>Allow</span></div></div>'

const sb = '<div class="sb"><span>10:45</span><i></i></div>'
const keyRow = (r, i) => `<div>${i === 2 ? '<i class="k">⇧</i>' : ""}${[...r].map((k) => `<i>${k}</i>`).join("")}${i === 2 ? '<i class="k">⌫</i>' : ""}</div>`
const keys = `<div class="kb">${["qwertyuiop", "asdfghjkl", "zxcvbnm"].map(keyRow).join("")}<div><i class="k">123</i><i class="w">space</i><i class="k">return</i></div></div>`
// `end`: how far up the page ends, so the piece you comment on sits just above the box.
const body = (x, o) => `<div class="pg ${o.end ? "end" : ""}" ${o.end ? `style="bottom:${o.end}px"` : ""}>${x}</div>`
const phone = (x, dock, o = {}) => `<div class="phone ui ${o.kb ? "kbd" : ""}">${sb}${o.nav || nav()}${body(x, o)}<div class="dk">${o.snack ? snack(o.snack) : ""}<div style="position:relative">${o.menu ? menu : ""}${dock}</div></div>${o.kb ? keys : ""}${o.over || ""}<div class="home"></div></div>`

const F = {
  rest: () => phone(page, B.one()),
  menu: () => phone(page, B.one(), { menu: 1 }),
  type: () => phone(page, B.multi(), { kb: 1 }),
  rec: (s) => phone(page, B.rec(s)),
  writeSend: () => phone(page, B.writeSend()),
  sent: () => phone(sentCard(REPLY), B.after(), { nav: AGENT, snack: "Sent 1 answer and a reply" }),
  write: () => phone(page, B.write()),
  ready: () => phone(page, B.ready()),
  edit: () => phone(page, B.edit(), { kb: 1 }),
  cTap: () => phone(picked, B.cBox(), { kb: 1, end: 392 }),
  cRec: () => phone(picked, B.cRec(), { end: 114 }),
  cPageWrite: () => phone(noted(pWrite), B.sendC(), { end: 82 }),
  cPageReady: () => phone(noted(pReady), B.sendC(), { end: 82 }),
  cPageBad: () => phone(noted(pBad), B.open1(), { end: 82 }),
  cSent: () => phone(sentCard(NOTED) + ask(), B.afterAsk(), { nav: AGENT, snack: "Sent a comment" }),
  cBoxWrite: () => phone(picked, B.cWrite(), { end: 114 }),
  cBoxReady: () => phone(picked, B.cReady(), { end: 204 }),
  ask: () => phone(page, B.one(), { over: ALERT }),
  denied: () => phone(page, B.denied()),
  failed: () => phone(page, B.failed()),
  offline: () => phone(page, B.offline()),
  unsent: () => phone(sentCard(REPLY, UNSENT), B.after(), { nav: nav("Not sent", 1) }),
}

// iPad: the list stays, and the bar is at most 620 wide.
const card = ([name, at, line], [a, b], on) => `<div class="card ${on ? "sel" : ""}"><span class="orb" style="background:radial-gradient(circle at 30% 28%,${a},transparent 60%),${b}"></span><div><div class="r1"><b>${name}</b><span class="m">${at}</span></div><p class="line">${line}</p></div></div>`
const LIST = card(["Trail map reprint", "10:41", "Which paper should we print on?"], ["#5db3f2", "#4352cf"], 1) + card(["Visitor centre signs", "10:20", "Two sizes, or one for all?"], ["#ff8a6b", "#8b6cf0"]) + card(["Volunteer rota", "09:56", "Is the spring list final?"], ["#33c2ae", "#262c8a"])
const pad = (x, dock, o = {}) => `<div class="pad ui">${sb}<div class="side"><div class="nav"><div class="gl">${ic("side", 20)}</div><div class="sp"></div><div class="gl">${dots}</div></div><div class="in"><h2 class="s">3 need you. <em>1 with agent.</em></h2><div class="list">${LIST}</div></div></div><div class="pane">${o.nav || nav()}${body(x, o)}<div class="dk">${o.snack ? snack(o.snack) : ""}${dock}</div></div><div class="home" style="width:220px"></div></div>`
F.padRest = () => pad(page, B.one())
F.padRec = () => pad(picked, B.cRec(), { end: 108 })
F.padWrite = () => pad(noted(pWrite), B.sendC(), { end: 82 })
F.padSent = () => pad(sentCard(NOTED) + ask(), B.afterAsk(), { nav: AGENT, snack: "Sent a comment" })
