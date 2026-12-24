// Commenting prototype. One page and one state; the direction (a, b, c) only decides where
// comments are drawn. Everything is invented and nothing leaves the browser.
const D = document.body.dataset.dir
const NAMES = { a: "Below the block", b: "Popover", c: "Focus and margin" }
const Q = new URLSearchParams(location.search)
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

const I = {
  comment: '<path d="M21 14a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-4 3 2 4-4 5 5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>', dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  check: '<path d="m5 12 5 5 9-10"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
  ask: '<path d="M21 14a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/><path d="M10 8.5a2.2 2.2 0 1 1 2.6 2.2v.9M12.6 13.6v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', reply: '<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>',
}
const i = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`

// ---- The page -------------------------------------------------------------------------------
const KIND = { p1: "paragraph", l1: "list item", l2: "list item", l3: "list item", ask: "question", note: "note", p2: "paragraph" }
const kind = (p) => KIND[p] ?? `line ${p.slice(1)}`
const named = (p) => (KIND[p] ? `this ${KIND[p]}` : kind(p))
const piece = (id, cls, html, after = "") =>
  `<div class="piece ${cls}" data-p="${id}"><span class="txt">${html}</span><span data-m="${id}"></span>${after}</div><div class="slot" data-s="${id}"></div>`
const LINES = [
  [12, "", "const index = await openIndex()"],
  [13, "add", "const hits = index.find(words, { limit: 20 })"],
  [14, "add", "if (hits.length === 0) return similar(words)"],
  [15, "", "return hits.map(toCard)"],
]
const PAGE = `
<h1>Faster search for the recipe app</h1>
<p class="desc">A small index replaces the slow lookup.</p>
<div class="b">${piece("p1", "", "Search now reads from a small index that is rebuilt each night. A search takes about 40 ms, down from 900 ms, and it still works when the phone is offline.")}</div>
<h2>What changes for cooks</h2>
<ul>
<li>${piece("l1", "", "Results appear while you type, from the second letter.")}</li>
<li>${piece("l2", "", "New recipes show up the next morning, not at once.")}</li>
<li>${piece("l3", "", "Spelling mistakes still find the dish: “lasanga” finds lasagne.")}</li>
</ul>
<div class="b"><div class="piece card" data-p="ask"><div class="eyebrow">${i("ask")} Question for you<span data-m="ask"></span><button data-act="ask-comment" aria-label="Comment on this question">${i("comment")}</button></div>
<p class="q txt">What should an empty search show?</p>
<div role="radiogroup" aria-label="Options">
${["Recent searches|Recommended", "Popular this week|", "Nothing|"].map((o, n) => { const [t, r] = o.split("|"); return `<button class="opt" role="radio" aria-checked="false" data-act="opt" data-n="${n}"><i></i>${t}${r ? `<em>${r}</em>` : ""}</button>` }).join("")}
</div><button class="skip" data-act="skip">Skip</button></div><div class="slot" data-s="ask"></div></div>
<h2>The code</h2>
<div class="b code"><header><span>search.ts</span><span>+2</span></header>
${LINES.map(([n, c, t]) => `<div class="piece line ${c}" data-p="c${n}"><span class="n">${n}</span><span class="txt">${esc(t)}</span><span data-m="c${n}"></span></div><div class="slot" data-s="c${n}"></div>`).join("")}</div>
<div class="b"><div class="piece note" data-p="note"><b>${i("info")} Note</b><span class="txt">The first build of the index takes about four minutes. Search uses the old lookup until it is ready.</span><span data-m="note"></span></div><div class="slot" data-s="note"></div></div>
<div class="b">${piece("p2", "", "Next I will test it with the full list of 12,000 recipes and write down the times here.")}</div>`

const SEED = () => [
  { id: "t1", p: "l2", status: "open", msgs: [
    { id: "m1", who: "You", at: "09:12", text: "Can a new recipe show up sooner? People look for it right after saving." },
    { id: "m2", who: "Agent", at: "09:20", text: "Yes. I can add each new recipe to the index when it is saved. That adds about 10 ms to a save." }] },
  { id: "t2", p: "l2", status: "resolved", msgs: [
    { id: "m3", who: "You", at: "08:40", text: "Say “the next morning” instead of “after the batch”." },
    { id: "m4", who: "Agent", at: "08:44", text: "Changed." }] },
  { id: "t3", p: "p2", status: "resolved", msgs: [
    { id: "m5", who: "You", at: "Yesterday", text: "Please test with the full list, not a sample." },
    { id: "m6", who: "Agent", at: "Yesterday", text: "Agreed, it is the next step now." }] },
]
const VOICE = { p1: "Please say how big the index is on the phone.", c14: "Log the empty searches too, so we can see what is missing.", ask: "Could we show recent searches first and popular below?" }

let S // state
const fresh = () => ({ threads: SEED(), c: null, open: new Set(), pop: null, focus: null, answer: null, sentAnswer: false, reply: "", snack: null, seq: 10 })
S = fresh()

// ---- Stage ----------------------------------------------------------------------------------
const coarse = matchMedia("(pointer: coarse)").matches
const phone = () => Q.get("view") === "phone" || (Q.get("view") !== "desktop" && innerWidth < 860)
$("#app").innerHTML = `<div id="stage" data-d="${D}"><div id="screen">
<div id="status"><span>9:41</span><span class="bat"></span></div>
<div id="nav"><div class="glass"><a href="board.html">${i("left")} Board</a></div><div class="glass"><button data-act="menu" aria-label="Prototype menu">${i("dots")}</button></div></div>
<div id="scroll"><div id="content">${PAGE}<div id="layer"></div></div></div>
<div id="snack" role="status"></div><div id="dock"></div>
<div id="kb" aria-hidden="true">${["qwertyuiop", "asdfghjkl", "⇧zxcvbnm⌫"].map((r) => `<div class="k">${[...r].map((k) => `<span class="${/[⇧⌫]/.test(k) ? "w" : ""}">${k}</span>`).join("")}</div>`).join("")}<div class="k"><span class="x">123</span><span class="s">space</span><span class="x">return</span></div></div>
<div id="sheet"></div></div></div>`
const stage = $("#stage"), screen_ = $("#screen"), scroll = $("#scroll"), content = $("#content"), layer = $("#layer"), dock = $("#dock")
function fit() {
  const ph = phone()
  stage.className = [ph ? "phone" : "desktop", coarse ? "touch" : "sim", ph && innerWidth > 500 ? "framed" : "", stage.classList.contains("kb") ? "kb" : "", stage.classList.contains("focus") ? "focus" : ""].join(" ")
}
fit()
addEventListener("resize", () => { fit(); render() })
// On a real phone the screen follows the part of the page the keyboard leaves free.
if (coarse && window.visualViewport) {
  const follow = () => {
    if (!phone() || innerWidth > 500) return
    screen_.style.cssText = `position:absolute;top:${visualViewport.offsetTop}px;height:${visualViewport.height}px`
    if (stage.classList.contains("kb")) reveal()
  }
  visualViewport.addEventListener("resize", follow)
  visualViewport.addEventListener("scroll", follow)
}

// ---- Helpers --------------------------------------------------------------------------------
const el = (p) => $(`.piece[data-p="${p}"]`)
const txt = (p) => $(".txt", el(p))
const of = (p) => S.threads.filter((t) => t.p === p)
const isPend = (t) => t.msgs.every((m) => m.pending)
const pendings = () => S.threads.flatMap((t) => t.msgs.filter((m) => m.pending).map((m) => ({ t, m })))
const rel = (r) => { const c = content.getBoundingClientRect(); return { left: r.left - c.left, top: r.top - c.top, right: r.right - c.left, bottom: r.bottom - c.top, width: r.width } }
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`
function rangeOf(p, q) {
  const walk = document.createTreeWalker(txt(p), NodeFilter.SHOW_TEXT), r = document.createRange()
  let n, at = 0, begun = false
  while ((n = walk.nextNode())) {
    if (!begun && q.s <= at + n.length) { r.setStart(n, q.s - at); begun = true }
    if (begun && q.e <= at + n.length) { r.setEnd(n, q.e - at); return r }
    at += n.length
  }
  return r
}

// ---- Drawing a comment ----------------------------------------------------------------------
function box(c) {
  if (c.rec) return `<div class="box open" data-box><div class="rec"><button class="ib" data-act="rec-x" aria-label="Discard recording">${i("x")}</button><span class="wave">${Array.from({ length: 22 }, (_, n) => `<i style="animation-delay:${(n * 137) % 900}ms"></i>`).join("")}</span><time>0:04</time><button class="ib" data-act="rec-stop" aria-label="Stop and write the text">${i("stop")}</button></div></div>`
  const open = c.wide || c.text || c.mid
  const what = c.tid && !c.mid ? "Reply…" : c.q ? "Comment on this text…" : `Comment on ${named(c.p)}…`
  return `<div class="box ${open ? "open" : ""}" data-box>${c.q && !c.mid ? `<div class="quote">${esc(c.q.t)}</div>` : ""}
<textarea rows="1" aria-label="${what}" placeholder="${what}">${esc(c.text)}</textarea>
<div class="tools"><button class="ib full" style="place-content:center;align-items:center" data-act="img" aria-label="Attach a picture">${i("img")}</button><button class="ib" data-act="mic" aria-label="Speak your comment">${i("mic")}</button><span class="sp full"></span>
<button class="btn ghost full" data-act="cancel">Cancel</button><button class="btn ink full" data-act="add" ${c.text.trim() ? "" : "disabled"}>${c.mid ? "Save" : c.tid ? "Add reply" : "Add comment"}</button></div></div>`
}
function msg(t, m, n) {
  if (S.c?.mid === m.id && !(D === "c" && phone())) return box(S.c)
  return `<div class="msg"><div class="who"><b class="${m.who === "Agent" ? "ag" : ""}">${m.who}</b>${m.pending ? '<span class="tag">Pending</span>' : `<time>${m.at}</time>`}
${m.pending ? `<span class="ed"><button data-act="edit" data-t="${t.id}" data-id="${m.id}" aria-label="Edit comment">${i("edit")}</button><button data-act="del" data-t="${t.id}" data-id="${m.id}" aria-label="Delete comment">${i("trash")}</button></span>` : ""}</div>
${n === 0 && t.q ? `<div class="quote">${esc(t.q.t)}</div>` : ""}<p>${esc(m.text)}</p></div>`
}
function thread(t, fold = true) {
  const last = t.msgs.at(-1), pend = isPend(t), res = t.status === "resolved"
  if (fold && !pend && !S.open.has(t.id) && S.c?.tid !== t.id)
    return `<div class="th ${res ? "res" : ""}"><button class="row" data-act="open" data-t="${t.id}" aria-expanded="false">${t.fresh ? '<span class="dot"></span>' : i(res ? "check" : "comment")}<span class="t"><b>${res ? "Resolved" : last.who}</b> ${esc(res ? t.msgs[0].text : last.text)}</span><span class="c">${t.msgs.length}</span>${i("down")}</button></div>`
  const wait = last.who === "You" && !last.pending
  const replying = S.c?.tid === t.id && !S.c.mid && !(D === "c" && phone())
  const foot = pend || replying ? "" : `<div class="foot"><span>${res ? "Resolved" : wait ? "With the agent" : last.pending ? "Reply goes with Send" : ""}</span><i class="sp"></i>${fold ? `<button class="btn" data-act="fold" data-t="${t.id}">Close</button>` : ""}${res ? `<button class="btn" data-act="reopen" data-t="${t.id}">Reopen</button>` : `<button class="btn" data-act="resolve" data-t="${t.id}">Resolve</button><button class="btn" data-act="reply" data-t="${t.id}">Reply</button>`}</div>`
  return `<div class="th ${pend ? "pend" : ""} ${res ? "res" : ""}" data-th="${t.id}">${t.msgs.map((m, n) => msg(t, m, n)).join("")}${foot}${replying ? box(S.c) : ""}</div>`
}
const newBox = (p) => S.c && S.c.p === p && !S.c.tid && !S.c.mid
const sorted = (p) => [...of(p)].sort((a, b) => (a.status === "resolved") - (b.status === "resolved"))

// ---- Render ---------------------------------------------------------------------------------
function render() {
  const ph = phone(), c = S.c
  const target = c?.p ?? (S.pop?.p || S.focus)
  $$(".piece").forEach((e) => {
    e.classList.toggle("on", e.dataset.p === target)
    e.classList.toggle("quoted", e.dataset.p === target && !!c?.q)
  })
  stage.classList.toggle("focus", D === "c" && ph && !!S.focus)
  $$(".slot").forEach((s) => {
    const p = s.dataset.s
    s.innerHTML = D === "a" ? sorted(p).map((t) => thread(t)).join("") + (newBox(p) ? box(c) : "") : ""
  })
  $$("[data-m]").forEach((s) => {
    // Beside margin notes only resolved comments need a mark: the open ones are in view.
    const all = of(s.dataset.m), notes = D === "c" && !ph
    const ts = notes ? all.filter((t) => t.status === "resolved" && !S.open.has(t.id)) : all
    const live = ts.filter((t) => t.status !== "resolved")
    const n = (live.length ? live : ts).length, pend = live.some((t) => t.msgs.some((m) => m.pending))
    s.outerHTML = D === "a" || !ts.length
      ? `<span data-m="${s.dataset.m}"></span>`
      : `<span data-m="${s.dataset.m}"><button class="mark ${pend ? "p" : ""} ${live.length ? "" : "r"} ${ts.some((t) => t.fresh) ? "nu" : ""}" data-act="mark" data-id="${s.dataset.m}" aria-label="${plural(n, "comment")}${pend ? ", pending" : live.length ? "" : ", resolved"}">${i(live.length ? "comment" : "check")}${n}</button></span>`
  })
  $$(".opt").forEach((o) => o.setAttribute("aria-checked", String(S.answer === +o.dataset.n)))
  $(".skip").textContent = S.answer === "skip" ? "Skipped · Undo skip" : "Skip"
  layer.innerHTML = ""
  if (D === "b") drawPop(ph)
  if (D === "c") ph ? drawConv() : drawNotes()
  if (ph && !coarse && c?.q && !c.wide && !c.rec && !c.text) iosMenu(c)
  drawDock(); paint(); grow(); drawSnack()
}
function paint() {
  if (!window.CSS?.highlights) return
  const sent = [], pend = []
  for (const t of S.threads) if (t.q && t.status !== "resolved") (isPend(t) ? pend : sent).push(rangeOf(t.p, t.q))
  CSS.highlights.set("sent", new Highlight(...sent))
  CSS.highlights.set("pending", new Highlight(...pend))
  CSS.highlights.set("active", new Highlight(...(S.c?.q ? [rangeOf(S.c.p, S.c.q)] : [])))
}
function anchor(p, q) {
  if (q) { const rs = [...rangeOf(p, q).getClientRects()]; const l = rel(rs.at(-1)); return { ...l, mid: (l.left + l.right) / 2, first: rel(rs[0]) } }
  const r = rel(el(p).getBoundingClientRect())
  return { ...r, bottom: r.bottom + 6, mid: r.left + 34 }
}
function drawPop(ph) {
  const c = S.c, pop = S.pop
  const p = pop?.p ?? c?.p
  if (!p) return
  const ts = sorted(p)
  const menu = pop?.menu
  const inner = menu
    ? `<div class="menu"><button class="btn" data-act="pop-comment">${i("comment")} Comment</button>${c?.q ? `<button class="btn" data-act="quote">${i("reply")} Quote in reply</button>` : `<button class="btn" data-act="pop-mic">${i("mic")} Speak</button>`}</div>`
    : `<div class="in">${pop?.threads ? ts.map((t) => thread(t, t.status === "resolved")).join("") : ""}${newBox(p) ? box(c) : pop?.threads && !c ? `<div class="addrow"><button class="btn ghost" data-act="pop-comment">${i("plus")} New comment</button></div>` : ""}</div>`
  const a = anchor(p, c?.q ?? null), W = content.clientWidth
  const node = document.createElement("div")
  node.className = "pop"
  node.setAttribute("data-pop", "")
  node.innerHTML = `<span class="arrow"></span>${inner}`
  layer.append(node)
  const side = !ph && !menu
  if (side) {
    const col = rel(txt("p1").getBoundingClientRect())
    node.classList.add("side")
    Object.assign(node.style, { left: `${Math.max(col.left + 640, a.left) + 22}px`, top: `${(c?.q ? a.first.top : rel(el(p).getBoundingClientRect()).top) - 12}px`, width: "312px" })
    return
  }
  const w = menu ? node.offsetWidth : W - 24
  const left = Math.min(Math.max(12, a.mid - w / 2), W - 12 - w)
  Object.assign(node.style, { left: `${left}px`, top: `${a.bottom + 10}px`, width: menu ? "" : `${w}px` })
  node.style.setProperty("--ax", `${Math.min(Math.max(22, a.mid - left), w - 22)}px`)
}
function drawConv() {
  if (!S.focus) return
  const ts = sorted(S.focus)
  if (!ts.length) return
  const a = rel(el(S.focus).getBoundingClientRect()), node = document.createElement("div")
  node.className = "conv"
  node.setAttribute("data-pop", "")
  node.innerHTML = ts.map((t) => thread(t, t.status === "resolved")).join("")
  Object.assign(node.style, { left: "12px", right: "12px", top: `${a.bottom + 12}px` })
  layer.append(node)
}
function drawNotes() {
  const items = []
  for (const e of $$(".piece")) {
    const p = e.dataset.p, top = rel(e.getBoundingClientRect()).top
    for (const t of of(p)) if (t.status !== "resolved" || S.open.has(t.id)) items.push({ p, top, html: thread(t, t.status === "resolved"), act: S.c?.tid === t.id || S.c?.mid && t.msgs.some((m) => m.id === S.c.mid) })
    if (newBox(p)) items.push({ p, top, html: box(S.c), act: true })
  }
  let floor = 0
  const col = rel(txt("p1").getBoundingClientRect()).left + 640
  // The note being written keeps its place beside the text; the ones above it give way.
  const nodes = items.map((it) => {
    const n = document.createElement("div")
    n.className = `mnote ${it.act ? "act" : ""}`
    n.setAttribute("data-pop", "")
    n.dataset.for = it.p
    n.innerHTML = it.html
    n.style.left = `${col + 32}px`
    layer.append(n)
    return { it, n, top: it.top - 6 }
  })
  for (const x of nodes) { x.top = Math.max(x.top, floor); floor = x.top + x.n.offsetHeight + 10 }
  const act = nodes.findIndex((x) => x.it.act)
  if (act >= 0) {
    nodes[act].top = nodes[act].it.top - 6
    for (let k = act - 1, ceil = nodes[act].top; k >= 0; k--) { nodes[k].top = Math.min(nodes[k].top, ceil - nodes[k].n.offsetHeight - 10); ceil = nodes[k].top }
    for (let k = act + 1, f = nodes[act].top + nodes[act].n.offsetHeight + 10; k < nodes.length; k++) { nodes[k].top = Math.max(nodes[k].it.top - 6, f); f = nodes[k].top + nodes[k].n.offsetHeight + 10 }
  }
  for (const x of nodes) x.n.style.top = `${x.top}px`
}
function iosMenu(c) {
  const a = anchor(c.p, c.q), n = document.createElement("div")
  n.className = "iosmenu"
  n.innerHTML = "<span>Copy</span><span>Look Up</span><span>Translate</span>"
  layer.append(n)
  Object.assign(n.style, { left: `${Math.min(Math.max(12, a.mid - n.offsetWidth / 2), content.clientWidth - n.offsetWidth - 12)}px`, top: `${a.first.top - 54}px` })
}
function drawDock() {
  const c = S.c, ph = phone()
  if (D === "c" && ph && c) {
    const on = c.mid ? "Edit your comment" : c.tid ? "Reply on" : "On"
    dock.className = "cm"
    dock.innerHTML = `<div class="to"><span>${on} <b>${c.q ? `“${esc(c.q.t)}”` : named(c.p)}</b></span><button class="ib" data-act="leave" aria-label="Stop commenting">${i("x")}</button></div>${box(c)}`
    return
  }
  const typing = document.activeElement?.closest?.("[data-box]")
  dock.className = typing && ph ? "away" : ""
  const n = pendings().length, ans = S.answer !== null && !S.sentAnswer
  const parts = [ans && "answer", n && plural(n, "comment"), S.reply.trim() && "reply"].filter(Boolean)
  const label = parts.length > 2 ? `Send ${plural(n + 2, "item")}` : parts.length ? `Send ${parts.join(" + ")}` : S.answer === null ? "Answer 1" : "Send"
  const act = parts.length ? "send" : S.answer === null ? "jump-ask" : "none"
  dock.innerHTML = `${n ? `<button class="meta" data-act="next-pending">${n} pending ${i("right")}</button>` : ""}<div class="r"><textarea id="reply" rows="1" aria-label="Reply" placeholder="Reply…">${esc(S.reply)}</textarea><button class="btn ${act === "jump-ask" ? "cobalt" : "ink"}" data-act="${act}" ${act === "none" ? "disabled" : ""}>${label}${act === "send" ? i("up") : ""}</button></div>`
}
function drawSnack() {
  $("#snack").innerHTML = S.snack ? `<div>${esc(S.snack.text)}${S.snack.undo ? '<button data-act="undo">Undo</button>' : ""}</div>` : ""
}
let snackT
function snack(text, undo) {
  S.snack = { text, undo }; drawSnack(); clearTimeout(snackT)
  snackT = setTimeout(() => { S.snack = null; drawSnack() }, 6000)
}
const grow = () => $$("textarea").forEach((t) => { t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 132)}px` })

// ---- Moving the page ------------------------------------------------------------------------
const free = () => {
  const top = phone() ? 104 : 84, s = scroll.clientHeight
  const low = stage.classList.contains("kb") && stage.classList.contains("sim") ? 292 : 0
  const bar = dock.classList.contains("away") ? 0 : dock.offsetHeight + 12
  return { top, bottom: s - low - bar - 14 }
}
function reveal() {
  const p = S.c?.p ?? S.pop?.p ?? S.focus
  if (!p) return
  const f = free(), base = scroll.getBoundingClientRect().top
  const target = el(p).getBoundingClientRect()
  let dy = 0
  if (D === "c" && phone()) { if (S.focus) dy = target.top - base - f.top - 12 } else {
    const b = ((D === "b" ? null : $("#content [data-box]")) ?? $("[data-pop]") ?? el(p)).getBoundingClientRect()
    if (b.bottom - base > f.bottom) dy = b.bottom - base - f.bottom
    else if (target.top - base < f.top) dy = target.top - base - f.top
  }
  if (Math.abs(dy) > 2) scroll.scrollBy({ top: dy, behavior: Q.has("still") ? "instant" : "smooth" })
}
function keyboard(on) {
  stage.classList.toggle("kb", on && phone())
}

// ---- Commenting -----------------------------------------------------------------------------
const busy = () => S.c && (S.c.text.trim() || S.c.rec)
function start(p, q = null, more = {}) {
  S.c = { p, q, text: "", tid: null, mid: null, wide: false, rec: false, ...more }
  if (D === "c" && phone() && !q) S.focus = p
}
// Focus runs in the tap itself: iOS raises the keyboard only then.
function write() {
  if (S.c) S.c.wide = true
  if (D === "b" && S.pop) S.pop.menu = false
  if (D === "c" && phone()) S.focus = S.c.p
  render()
  const t = $("[data-box] textarea")
  if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length) }
  reveal()
}
function leave() { S.c = null; S.pop = null; S.focus = null; document.activeElement?.blur?.(); keyboard(false); render() }
function add() {
  const c = S.c
  if (!c?.text.trim()) return
  const text = c.text.trim(), id = `m${S.seq++}`
  if (c.mid) S.threads.flatMap((t) => t.msgs).find((m) => m.id === c.mid).text = text
  else if (c.tid) S.threads.find((t) => t.id === c.tid).msgs.push({ id, who: "You", text, pending: true })
  else S.threads.push({ id: `t${S.seq++}`, p: c.p, q: c.q, status: "open", msgs: [{ id, who: "You", text, pending: true }] })
  if (c.tid) S.open.add(c.tid)
  S.c = null
  if (D === "b") S.pop = null
  if (D === "c") S.focus = null
  getSelection()?.removeAllRanges()
  document.activeElement?.blur?.(); keyboard(false); render()
}
function restore(json) { S.threads = json }
const copy = () => JSON.parse(JSON.stringify(S.threads))
let agentT
function send() {
  const before = copy(), wasAnswer = S.answer, ps = pendings(), reply = S.reply, sentBefore = S.sentAnswer
  const bits = [S.answer !== null && !S.sentAnswer && "1 answer", ps.length && plural(ps.length, "comment"), reply.trim() && "a reply"].filter(Boolean)
  for (const { t, m } of ps) { m.pending = false; m.at = "now"; S.open.delete(t.id) }
  if (S.answer !== null) S.sentAnswer = true
  S.reply = ""; S.c = null; S.pop = null; S.focus = null
  document.activeElement?.blur?.(); keyboard(false)
  const ids = [...new Set(ps.map((x) => x.t.id))]
  clearTimeout(agentT)
  // The agent only hears of it once the time to undo is over.
  agentT = setTimeout(() => {
    for (const t of S.threads) if (ids.includes(t.id)) { t.msgs.push({ id: `m${S.seq++}`, who: "Agent", at: "now", text: "Good point. I changed it and marked the new words on the page." }); t.fresh = true }
    if (!S.c) render()
  }, 7000)
  snack(`Sent ${bits.join(" and ")}`, () => { clearTimeout(agentT); restore(before); S.answer = wasAnswer; S.sentAnswer = sentBefore; S.reply = reply })
  render()
}
let atPending = 0
function nextPending() {
  const list = pendings(); if (!list.length) return
  const { t } = list[atPending++ % list.length]
  S.c = null
  if (D === "b") S.pop = { p: t.p, threads: true }
  if (D === "c" && phone()) { start(t.p) }
  if (D === "a") S.open.add(t.id)
  render(); scroll.scrollBy({ top: el(t.p).getBoundingClientRect().top - scroll.getBoundingClientRect().top - free().top - 30, behavior: "smooth" })
}

// ---- Input ----------------------------------------------------------------------------------
const ACT = {
  menu: () => sheet(true), "sheet-x": () => sheet(false),
  opt: (b) => { if (S.sentAnswer) return; const n = +b.dataset.n; S.answer = S.answer === n ? null : n; render() },
  skip: () => { if (S.sentAnswer) return; S.answer = S.answer === "skip" ? null : "skip"; render() },
  "ask-comment": () => pick("ask", true),
  mark: (b) => {
    const p = b.dataset.id
    of(p).forEach((t) => { t.fresh = false })
    if (D === "b") { S.c = null; S.pop = S.pop?.p === p && S.pop.threads ? null : { p, threads: true }; render(); reveal() }
    else if (phone()) { start(p); render(); reveal() } else { of(p).forEach((t) => S.open.add(t.id)); render() }
  },
  open: (b) => { S.open.add(b.dataset.t); S.threads.find((t) => t.id === b.dataset.t).fresh = false; render() },
  fold: (b) => { S.open.delete(b.dataset.t); if (S.c?.tid === b.dataset.t) S.c = null; render() },
  resolve: (b) => { const was = copy(), t = S.threads.find((x) => x.id === b.dataset.t); t.status = "resolved"; S.open.delete(t.id); if (S.c?.tid === t.id) S.c = null; snack("Resolved", () => restore(was)); render() },
  reopen: (b) => { const t = S.threads.find((x) => x.id === b.dataset.t); t.status = "open"; S.open.add(t.id); render() },
  reply: (b) => { const t = S.threads.find((x) => x.id === b.dataset.t); start(t.p, null, { tid: t.id }); if (D === "b") S.pop = { p: t.p, threads: true }; write() },
  edit: (b) => { const t = S.threads.find((x) => x.id === b.dataset.t), m = t.msgs.find((x) => x.id === b.dataset.id); start(t.p, null, { mid: m.id, tid: t.msgs.length > 1 ? t.id : null, text: m.text }); if (D === "b") S.pop = { p: t.p, threads: true }; write() },
  del: (b) => { const was = copy(), t = S.threads.find((x) => x.id === b.dataset.t); t.msgs = t.msgs.filter((m) => m.id !== b.dataset.id); if (!t.msgs.length) S.threads = S.threads.filter((x) => x !== t); if (S.pop && !of(S.pop.p).length) S.pop = null; snack("Comment deleted", () => restore(was)); render() },
  cancel: () => { const c = S.c; if (c.text.trim() && !c.mid) snack("Comment discarded", () => { S.c = { ...c }; if (D === "c" && phone()) S.focus = c.p; if (D === "b") S.pop = { p: c.p } }); D === "b" && S.pop?.threads ? (S.c = null, document.activeElement?.blur?.(), keyboard(false), render()) : leave() },
  leave: () => ACT.cancel(), add,
  "pop-comment": () => { const p = S.pop?.p ?? S.c.p; if (!S.c) start(p); S.pop = { p, threads: S.pop?.threads }; write() },
  "pop-mic": () => { const p = S.pop.p; if (!S.c) start(p); S.pop = { p }; ACT.mic() },
  quote: () => { S.reply = `“${S.c.q.t}” `; getSelection()?.removeAllRanges(); leave(); $("#reply").focus() },
  mic: () => { S.c.rec = true; S.c.wide = true; if (D === "c" && phone()) S.focus = S.c.p; document.activeElement?.blur?.(); keyboard(false); render(); reveal() },
  "rec-x": () => { S.c.rec = false; render() },
  "rec-stop": () => { S.c.rec = false; S.c.text = `${S.c.text ? `${S.c.text} ` : ""}${VOICE[S.c.p] ?? "Please explain this part in one more sentence."}`; render(); reveal() },
  img: () => snack("Pictures are left out of this prototype"),
  "sel-comment": () => { getSelection()?.removeAllRanges(); if (D === "b") S.pop = { p: S.c.p }; write() },
  gut: (b) => { if (busy()) return; start(b.dataset.id); if (D === "b") S.pop = { p: b.dataset.id }; write() },
  send, "next-pending": nextPending,
  "jump-ask": () => el("ask").scrollIntoView({ behavior: "smooth", block: "center" }),
  undo: () => { const u = S.snack.undo; S.snack = null; u(); render() },
  reset: () => { clearTimeout(agentT); S = fresh(); sheet(false); keyboard(false); render(); scroll.scrollTo(0, 0) },
  go: (b) => { sheet(false); go(b.dataset.id) }, none() {},
}
// A tap on a block. The box shows as one line, without the keyboard, so a stray tap costs nothing.
function pick(p, sure = false) {
  if (busy()) { document.activeElement?.blur?.(); return }
  const same = S.c?.p === p || S.pop?.p === p
  if (same && !sure) return leave()
  S.pop = null; S.focus = null
  document.activeElement?.blur?.(); keyboard(false)
  if (D === "b") { S.c = null; S.pop = of(p).length ? { p, threads: true } : { p, menu: true } } else start(p)
  of(p).forEach((t) => { if (D !== "a") t.fresh = false })
  if (!phone()) return write()
  render(); reveal()
}
let hadSel = false, inUi = false
addEventListener("pointerdown", (e) => {
  hadSel = !getSelection().isCollapsed
  inUi = !!e.target.closest?.("[data-box],[data-pop],#dock,#snack,.gut,.selpill")
}, true)
// Buttons keep the field's focus, so the keyboard does not drop between two taps.
document.addEventListener("mousedown", (e) => { if (e.target.closest("button") && !e.target.closest("textarea")) e.preventDefault() })
$("#stage").addEventListener("click", (e) => {
  if (e.target.id === "sheet") return sheet(false)
  const b = e.target.closest("[data-act]")
  if (b) return ACT[b.dataset.act](b)
  if (e.target.closest("[data-box],[data-pop],#dock,#sheet,.th,a,button")) return
  // A press that began in the box can end elsewhere, because the keyboard moves the box.
  if (!getSelection().isCollapsed || hadSel || inUi) return
  const p = e.target.closest(".piece")
  // Options and their gaps belong to the answer, never to a comment.
  if (e.target.closest("[role=radiogroup]")) return
  if (D === "c" && S.focus && phone()) { if (!busy() && p?.dataset.p !== S.focus) leave(); return }
  if (p && (phone() || coarse)) return pick(p.dataset.p)
  if (!busy() && (S.c || S.pop)) leave()
})
document.addEventListener("focusin", (e) => {
  if (e.target.tagName !== "TEXTAREA") return
  const b = e.target.closest("[data-box]")
  if (b) { b.classList.add("open"); if (S.c) S.c.wide = true; if (D === "c" && phone()) { S.focus = S.c.p; stage.classList.add("focus") } $(".iosmenu")?.remove(); if (phone() && D !== "c") dock.className = "away" }
  keyboard(true); setTimeout(reveal, coarse ? 320 : 30)
})
document.addEventListener("focusout", (e) => {
  if (e.target.tagName !== "TEXTAREA") return
  setTimeout(() => { if (document.activeElement?.tagName !== "TEXTAREA") { keyboard(false); if (!(D === "c" && phone() && S.c)) drawDock(); grow() } }, 60)
})
document.addEventListener("input", (e) => {
  if (e.target.id === "reply") { S.reply = e.target.value; const at = e.target.selectionStart; drawDock(); const t = $("#reply"); t.focus(); t.setSelectionRange(at, at); return grow() }
  if (!S.c) return
  S.c.text = e.target.value
  const a = $("[data-act=add]"); if (a) a.disabled = !S.c.text.trim()
  grow()
  if (D === "c" && !phone()) return
})
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if ($("#sheet").classList.contains("show")) sheet(false); else if (S.c && busy()) document.activeElement?.blur?.(); else leave() }
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) S.c ? add() : pendings().length && send()
})
// Selected text becomes the target after a short rest, so the handles can be dragged.
let selT
document.addEventListener("selectionchange", () => {
  clearTimeout(selT)
  selT = setTimeout(() => {
    const s = getSelection()
    if (document.activeElement?.tagName === "TEXTAREA") return
    if (s.isCollapsed || !s.rangeCount) {
      if (!inUi && S.c?.q && !busy() && !S.c.wide) leave()
      return
    }
    const r = s.getRangeAt(0), from = r.startContainer.parentElement?.closest(".txt")
    if (!from || busy()) return
    const p = from.closest(".piece").dataset.p, pre = document.createRange()
    pre.selectNodeContents(from); pre.setEnd(r.startContainer, r.startOffset)
    const whole = from.textContent, a = pre.toString().length
    let b = whole.length
    if (from.contains(r.endContainer)) { pre.setEnd(r.endContainer, r.endOffset); b = pre.toString().length }
    const raw = whole.slice(a, b), t = raw.trim()
    if (!t) return
    const st = a + raw.indexOf(t)
    S.focus = null
    start(p, { t, s: st, e: st + t.length })
    if (phone()) { if (D === "b") S.pop = { p, menu: true }; render(); if (D !== "c") reveal() } else { const c = S.c; S.c = null; render(); S.c = c; selPill(c) }
  }, 250)
})
function selPill(c) {
  const a = anchor(c.p, c.q), n = document.createElement("div")
  n.className = "pop menu selpill"
  n.innerHTML = `<span class="arrow"></span><button class="btn" data-act="sel-comment">${i("comment")} Comment</button><button class="btn" data-act="quote">${i("reply")} Quote in reply</button>`
  layer.append(n)
  const left = Math.max(12, a.mid - n.offsetWidth / 2)
  Object.assign(n.style, { left: `${left}px`, top: `${a.bottom + 10}px` })
  n.style.setProperty("--ax", `${a.mid - left}px`)
}
// Mouse: a "+" in the margin beside the block under the pointer.
content.addEventListener("mousemove", (e) => {
  if (phone() || coarse || e.target.closest(".gut")) return
  const p = e.target.closest(".piece")
  if (!p) return
  $$(".piece.hover").forEach((x) => x !== p && x.classList.remove("hover"))
  if (p.classList.contains("hover") && $(".gut")) return
  p.classList.add("hover"); $(".gut")?.remove()
  const r = rel(p.getBoundingClientRect()), n = document.createElement("button")
  n.className = "gut"; n.dataset.act = "gut"; n.dataset.id = p.dataset.p
  n.setAttribute("aria-label", `Comment on ${named(p.dataset.p)}`); n.innerHTML = i("plus")
  const inset = p.matches(".line") ? r.left - 15 : r.left - 46
  Object.assign(n.style, { left: `${Math.max(2, inset)}px`, top: `${r.top - 2}px` })
  layer.append(n)
})
content.addEventListener("mouseleave", () => { $$(".piece.hover").forEach((x) => x.classList.remove("hover")); $(".gut")?.remove() })

// ---- Prototype menu and states --------------------------------------------------------------
const STATES = [["tap", "Tap a block"], ["select", "Select text"], ["write", "Write"], ["voice", "Voice"], ["pending", "Two pending"], ["thread", "Open thread"], ["reply", "Reply"], ["line", "Code line"], ["options", "Options and Send"], ["sent", "Sent"]]
function sheet(on) {
  $("#sheet").className = on ? "show" : ""
  $("#sheet").innerHTML = on ? `<div><b>Prototype</b><p>Direction</p><nav>${Object.entries(NAMES).map(([k, n]) => `<a href="${k}.html" class="${k === D ? "cur" : ""}">${k.toUpperCase()} ${n}</a>`).join("")}</nav><p>Jump to</p><nav>${STATES.map(([k, n]) => `<button data-act="go" data-id="${k}">${n}</button>`).join("")}</nav><p>Or</p><nav><button data-act="reset">Start again</button><button data-act="sheet-x">Close</button></nav></div>` : ""
}
function quoteOf(p, t) { const s = txt(p).textContent.indexOf(t); return { t, s, e: s + t.length } }
function two() {
  S.threads.push({ id: "t8", p: "p1", q: quoteOf("p1", "rebuilt each night"), status: "open", msgs: [{ id: "m8", who: "You", text: "Which time zone is “night”?", pending: true }] })
  S.threads.push({ id: "t9", p: "l1", status: "open", msgs: [{ id: "m9", who: "You", text: "Second letter is good. Keep it.", pending: true }] })
}
function go(k) {
  S = fresh(); keyboard(false); clearTimeout(agentT); getSelection()?.removeAllRanges(); render(); scroll.scrollTo(0, 0)
  const see = (p) => scroll.scrollBy({ top: el(p).getBoundingClientRect().top - scroll.getBoundingClientRect().top - 150, behavior: "instant" })
  if (k === "tap") pick("p1")
  if (k === "select") { const q = quoteOf("p1", "rebuilt each night"); getSelection().addRange(rangeOf("p1", q)) }
  if (k === "write" || k === "voice") { start("p1", quoteOf("p1", "rebuilt each night")); if (D === "b") S.pop = { p: "p1" }; if (k === "voice") ACT.mic(); else { S.c.text = "Which time zone is “night”?"; write() } }
  if (k === "pending") { two(); if (D === "b") S.pop = { p: "p1", threads: true }; if (D === "c" && phone()) start("p1"); render() }
  if (k === "thread" || k === "reply") { see("l2"); if (D === "a") S.open.add("t1"); if (D === "b") S.pop = { p: "l2", threads: true }; if (D === "c" && phone()) start("l2"); render(); if (k === "reply") ACT.reply({ dataset: { t: "t1" } }); else reveal() }
  if (k === "line") { see("c14"); start("c14"); if (D === "b") S.pop = { p: "c14" }; S.c.text = "Log the empty searches too."; write() }
  if (k === "options") { two(); S.answer = 0; render(); see("ask") }
  if (k === "sent") { two(); S.answer = 0; send() }
}
render()
document.fonts?.ready.then(() => { render(); if (location.hash) go(location.hash.slice(1)) })
