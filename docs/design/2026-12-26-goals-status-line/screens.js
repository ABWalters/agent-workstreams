// Three ways to show a goal, milestones and a status line. All threads are invented.
const svg = (d, s, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const P = {
  back: '<path d="m15 5-7 7 7 7"/>', fwd: '<path d="m9 5 7 7-7 7"/>', down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m6 15 6-6 6 6"/>',
  filter: '<path d="M3 7h18M6.5 12h11M10 17h4"/>', yes: '<path d="m5 12 5 5 9-10"/>',
  pen: '<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.5 3.5a2 2 0 0 1 2.8 2.8L13 14.5 9.5 15l.5-3.5z"/>',
  pic: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  side: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',
}
const ic = (n, s = 20, w) => svg(P[n], s, w)
const dots = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
const TINT = [["#4352cf", "#5db3f2", "#33c2ae"], ["#8b6cf0", "#262c8a", "#ff8a6b"], ["#5db3f2", "#8b6cf0", "#4352cf"], ["#262c8a", "#5db3f2", "#ff8a6b"], ["#33c2ae", "#4352cf", "#dfe8ff"], ["#ff8a6b", "#8b6cf0", "#5db3f2"]]
const orb = (n) => { const [a, b, c] = TINT[n]; return `<span class="orb" style="background:radial-gradient(circle at 26% 28%,${b},transparent 60%),radial-gradient(circle at 78% 72%,${c},transparent 50%),${a}"></span>` }

// ms: [state, text, time or owner]. x reached, n under way, o ahead.
const T = {
  hall: { o: 0, t: "Village hall booking page", ses: "Hall website", at: "3 min", ago: "3 min ago",
    note: "The form saves a booking. Reminder emails are half written.",
    goal: "Anyone can see the free evenings and book one without a phone call.",
    ms: [["x", "Read the old calendar", "09:12"], ["x", "Show the free evenings", "09:48"], ["n", "Booking form", "41 min"], ["n", "Reminder emails", "16 min"], ["o", "Note about the key", ""], ["o", "Go live", "your OK"]],
    body: `<h3>What the form asks for</h3><ul class="li"><li>Name and one phone number</li><li>The evening, from the free ones only</li><li>How many people, up to 80</li></ul>` },
  cook: { o: 1, t: "Family cookbook index", ses: "Cookbook", at: "9 min", ago: "9 min ago",
    note: "Puddings are sorted. Checking the soups for duplicates.",
    goal: "Find any recipe by name, by cook or by main ingredient.",
    ms: [["x", "Scan the notebooks", "Mon"], ["x", "Read the handwriting", "Mon"], ["x", "Fix the spellings", "Tue"], ["x", "Names of the cooks", "Tue"], ["x", "Breads", "Tue"], ["x", "Mains", "09:20"], ["x", "Puddings", "10:31"], ["n", "Soups", "9 min"], ["o", "Preserves", ""], ["o", "Ingredient list", ""], ["o", "Page numbers", ""], ["o", "Print a proof", "your OK"]],
    body: `<h3>Two recipes need a name</h3><p>Page 41 and page 67 have no title. I will list them at the end.</p>` },
  photo: { o: 2, t: "Photo archive clean-up", ses: "Albums", at: "08:53", stale: "1 h 52", ago: "at 08:53",
    note: "Comparing 2,300 photos to find the copies.",
    goal: "One copy of each photo, in folders by year.",
    ms: [["x", "Copy everything to one disk", "08:10"], ["n", "Find the copies", ""], ["o", "Sort by year", ""], ["o", "Delete the copies", "your OK"]],
    body: `<h3>Where the photos came from</h3><p>Two phones, one camera and an old laptop. The camera’s clock was an hour slow until March.</p>` },
  print: { o: 3, t: "Why the printer drops jobs", ses: "Office kit", at: "6 min", ago: "6 min ago",
    note: "The queue fills when two large files arrive together.", ms: [],
    body: `<h3>What we know</h3><ul class="li"><li>Small files always print</li><li>It started after the June update</li></ul>` },
  beds: { o: 4, t: "Spring bed layout", ses: "Garden plan", at: "12 min", ago: "12 min ago", you: 1,
    note: "Both layouts are drawn. The seed order waits for your pick.",
    goal: "One planting plan that both families agree on.",
    ms: [["x", "Measure the beds", "Tue"], ["x", "Map the shade", "10:02"], ["n", "Choose a layout", "you"], ["o", "Seed list", ""], ["o", "Planting dates", ""]],
    ask: ["Raised beds along the fence, or by the shed?", "Along the fence", "By the shed"], body: "" },
  inv: { o: 5, t: "Invoice template", ses: "Paperwork", at: "10:20", ago: "10:20", done: 1,
    note: "The new template is in use for every client.",
    goal: "Send an invoice in under a minute.",
    ms: [["x", "Collect the old ones", "08:15"], ["x", "New layout", "09:05"], ["x", "Tax line for each item", "09:50"], ["o", "French version", ""]], body: "" },
}
const reached = (x) => x.ms.filter((m) => m[0] === "x").length
const count = (x) => `${reached(x)} of ${x.ms.length}`
const segs = (x) => `<span class="segs" role="img" aria-label="${count(x)} milestones reached">${x.ms.map((m) => `<i class="${m[0] === "n" && x.stale ? "w" : m[0] === "n" && x.you ? "n u" : m[0]}"></i>`).join("")}</span>`
const nudge = (x) => `<span class="ng">Idle ${x.stale} · Nudge</span>`
const under = (x) => x.ms.filter((m) => m[0] === "n").map((m) => m[1])

// What each approach adds under a Home card's status line.
const HOME = {
  A: (x) => (x.ms.length ? `<div class="strip2">${segs(x)}<span class="cnt">${count(x)}</span></div>` : ""),
  B: (x) => (x.ms.length ? `<div class="sub"><span class="tx">${x.done ? "1 left open" : `${x.stale ? "Was on" : "On"}: ${under(x).join(", ")}`}</span><span class="cnt">${count(x)}</span></div>` : ""),
  C: (x) => { const l = x.ms.filter((m) => m[0] === "x").at(-1); return l ? `<div class="sub">${ic("yes", 14, 2.6)}<span class="tx">${l[1]}</span><span class="cnt">${l[2]}</span></div>` : "" },
}
const card = (x, v, sel) => `<div class="card ${sel ? "sel" : ""}">${orb(x.o)}<div><div class="r1"><b>${x.t}</b>${x.done ? `<span class="tk">${ic("yes", 14, 2.8)}</span>` : ""}<span class="m">${x.at}</span></div><p class="now ${x.stale ? "old" : ""}">${x.note}</p>${HOME[v](x)}${x.you ? `<span class="pill mt"><i class="dot"></i>1 needs you</span>` : ""}${x.stale ? nudge(x) : ""}</div></div>`
const h = (a, b, c = "") => `<h2 class="${c}">${a}${b ? ` <em>${b}</em>` : ""}</h2>`
const sb = '<div class="sb"><span>10:45</span><i></i></div>'
const phone = (x, c = "") => `<div class="phone ui ${c}">${sb}${x}<div class="home"></div></div>`
const bar = (on) => `<div class="bar"><div class="tabs"><span class="${on ? "" : "on"}">You <i>1</i></span><span class="${on ? "on" : ""}">Agent <i>4</i></span></div><div class="go">${ic("pen", 22)}</div></div>`
const AG = ["hall", "cook", "photo", "print"]
const list = (ids, v, sel) => `<div class="list">${ids.map((i) => card(T[i], v, i === sel)).join("")}</div>`
const home = (v, agent) => phone(`<div class="nav"><div class="gl">${ic("filter")}</div><div class="sp"></div><div class="gl"><span><b class="n">3</b></span><span>${dots}</span></div></div><div class="scr">${h("1 needs you.", "4 with agent.", "l")}${agent ? list(AG, v) : `${list(["beds"], v)}<div class="gh" style="margin-top:22px"><h3>Finished</h3></div><div class="list">${card(T.inv, v)}</div>`}</div>${bar(agent)}`, agent ? "" : "short")

const head = (x, wide) => `<div class="hd"><div class="a ${x.you ? "" : "ink"}">${x.done ? `<span class="tk">${ic("yes", 12, 3)}</span>Finished` : `<i class="dot"></i>${x.you ? "Waiting on you" : "With agent"}`}${wide ? " · 10:04" : ""}</div><div class="b2">${x.ses}</div></div>`
const nav = (x) => `<div class="nav thr"><div class="gl">${ic("back")}</div>${head(x)}<div class="gl"><span>${ic("back")}</span><span>${ic("fwd")}</span><span>${dots}</span></div></div>`
const dock = (x) => x.done ? `<div class="dock" style="border:0;box-shadow:none;padding:0;background:none"><span class="b w">Done · back to Home</span></div>` : `<div class="dock">Reply to the agent<div>${ic("pic", 22)}${ic("mic", 22)}<span class="b ${x.you ? "c" : ""}">${x.you ? "Answer 1" : "Send"}</span></div></div>`
const goal = (x) => (x.goal ? `<p class="goal"><b>Goal</b> ${x.goal}</p>` : "")
const ago = (x) => (x.stale ? "Last word at 08:53. Nothing since." : `Agent, ${x.ago}`)
const say = (x) => `<div class="say"><p class="now ${x.stale ? "old" : ""}">${x.note}</p><p class="m">${ago(x)}</p>${x.stale ? nudge(x) : ""}</div>`
const mk = (s, x, who) => `<span class="mk">${s === "x" ? ic("yes", 17, 2.4) : `<i class="${s === "n" ? (x.stale ? "w" : who === "you" ? "y" : "n") : ""}"></i>`}</span>`
const row = (m, x, extra = "") => `<div class="ms ${m[0] === "n" && x.stale ? "w" : m[0] === "n" ? "live" : m[0]}">${mk(m[0], x, m[2])}<span class="t">${m[1]}</span>${extra}<span class="m">${m[0] === "n" && x.stale ? "not confirmed" : m[2]}</span></div>`
const more = (t) => `<div class="ms">${`<span class="mk" style="color:var(--mut)">${ic("fwd", 14, 2.4)}</span>`}<span class="t">${t}</span></div>`
// More than eight: what is reached folds to one line, and two of what is ahead show.
const rows = (x, extra = () => "") => {
  if (x.ms.length <= 8) return x.ms.map((m) => row(m, x, extra(m))).join("")
  const next = x.ms.filter((m) => m[0] === "o")
  return more(`Show the ${reached(x)} reached`) + x.ms.filter((m) => m[0] === "n").concat(next.slice(0, 2)).map((m) => row(m, x)).join("") + more(`${next.length - 2} more ahead`)
}
const ask = (x) => (x.ask ? `<div class="ask"><p class="m">Question for you</p><q>${x.ask[0]}</q><div class="op"><i></i>${x.ask[1]}<em>Agent’s pick</em></div><div class="op"><i></i>${x.ask[2]}</div></div>` : "")
const rest = (x) => (x.body ? `<div class="rest2">${x.body}</div>` : "")
const fin = (x, v) => `<div class="fin"><div class="f1"><span class="rg">${ic("yes", 20, 2.6)}</span>Finished.</div><p>${x.note}</p>${v === "A" ? `<div class="strip2">${segs(x)}<span class="cnt">${count(x)}</span></div>` : ""}${v === "C" ? "" : `<p class="m ${v === "B" ? "left" : ""}" style="margin-top:8px">Left open: French version</p>`}<p class="m" style="margin-top:8px">10:20 · took 2 h 14 min</p></div><div class="shw"><span class="ng">Show the page · 4 blocks</span></div>`

const PAGE = {
  // Open while the agent works, folded to the strip while something needs you.
  A: (x) => goal(x) + say(x) + (x.ms.length ? (x.you ? `<div class="plan ph" style="margin-top:6px">${segs(x)}<span class="act cnt" style="color:var(--ink)">${count(x)} ${ic("down", 15, 2.4)}</span></div>` : `<div class="plan"><div class="ph"><b>${count(x)} reached</b><span class="act">Hide ${ic("up", 15, 2.4)}</span></div>${rows(x)}</div>`) : "") + ask(x) + rest(x),
  B: (x) => say(x) + ask(x) + (x.ms.length ? `<div class="blk ${x.stale || x.you ? "" : "chg"}">${x.stale || x.you ? "" : `<p class="m" style="margin-bottom:6px"><span class="new">Updated</span>${x.ago} · Show changes</p>`}<div class="bh"><h3>Plan</h3><span class="cnt">${count(x)}</span></div>${goal(x).replace('class="goal"', 'class="goal" style="margin:0 0 10px!important"')}${rows(x, (m) => (m[1] === "Reminder emails" ? '<span class="com">1 comment</span>' : ""))}</div>` : "") + rest(x),
  C: (x) => { const r = x.ms.filter((m) => m[0] === "x").reverse(); return goal(x) + `<div class="trail"><div class="tr top">${mk("n", x)}<div><p class="t ${x.stale ? "old" : ""}">${x.note}</p><p class="m">${ago(x)}</p>${x.stale ? nudge(x) : ""}</div></div>${r.slice(0, 3).map((m) => `<div class="tr">${mk("x", x)}<div><p class="t">${m[1]}</p><p class="m">Reached ${/^\d/.test(m[2]) ? "at" : "on"} ${m[2]}</p></div></div>`).join("")}${r.length > 3 ? `<div class="tr"><span class="mk" style="color:var(--mut)">${ic("fwd", 14, 2.4)}</span><div class="old">Show ${r.length - 3} earlier</div></div>` : ""}</div>` + ask(x) + rest(x) },
}
// With a question open, C puts it above the trail.
const pageC = (x) => (x.you ? goal(x) + ask(x) + PAGE.C({ ...x, goal: "", ask: null }) : PAGE.C(x))
const body = (x, v) => h(x.t, "", "t") + (x.done ? fin(x, v) : v === "C" ? pageC(x) : PAGE[v](x))
const page = (id, v, c) => phone(`${nav(T[id])}<div class="scr">${body(T[id], v)}</div>${dock(T[id])}`, c)
const pad = () => `<div class="pad ui"><div class="sb"><span>10:45 Tue 22 Dec</span><i></i></div><div class="side"><div class="nav"><div class="gl">${ic("side")}</div><div class="sp"></div><div class="gl">${ic("filter")}</div><div class="gl">${ic("bell")}</div><div class="gl">${dots}</div></div><div class="in">${h("1 needs you.", "4 with agent.", "s")}${list(AG, "A", "hall")}</div>${bar(1)}</div><div class="pane"><div class="nav">${head(T.hall, 1)}<div class="gl">${ic("back")}</div><div class="gl">${ic("fwd")}</div><div class="gl">${dots}</div></div><div class="col">${body(T.hall, "A")}</div><div class="dock">Reply to the agent<div>${ic("pic", 22)}${ic("mic", 22)}<span class="b">Send</span></div></div></div></div>`

const fig = (id, html, b, t) => `<figure id="${id}">${html}<figcaption><b>${b}</b>${t || ""}</figcaption></figure>`
const CAP = {
  A: { agent: "Black is under way, green is reached, grey is ahead. The hollow piece went quiet.", you: "The finished card does not hide what was left open.", hall: "Two under way at once.", beds: "Folded, so the question stays on the first screen.", photo: "The mark goes hollow. The time becomes a clock time.", inv: "One milestone was never reached, and it says so.", cook: "Past eight, the reached ones fold to one line.", print: "Only the status line. No empty plan." },
  B: { agent: "One line of words. No bar.", you: "", hall: "You can comment on one line. Each tick marks the block as Updated.", beds: "The question comes first and the plan is under it.", photo: "", inv: "", cook: "", print: "" },
  C: { agent: "The last thing reached, and when.", you: "", hall: "The status line heads the trail. Nothing says what is ahead.", beds: "", photo: "", inv: "Nothing planned, so nothing can be left open.", cook: "The newest three, then the rest.", print: "" },
}
const NAME = { agent: "Home, Agent tab", you: "Home, You tab", hall: "Working, two under way", beds: "Waiting on you", photo: "Gone quiet", inv: "Finished", cook: "Twelve milestones", print: "No milestones" }
for (const v of ["A", "B", "C"]) document.getElementById(`s${v}`).innerHTML = Object.keys(NAME).map((k) => fig(`${v}-${k}`, k === "agent" ? home(v, 1) : k === "you" ? home(v, 0) : page(k, v, k === "hall" || k === "beds" ? "" : "short"), NAME[k], CAP[v][k])).join("")
document.getElementById("pad").innerHTML = fig("A-pad", pad(), "Approach A on iPad", "The list and the page show the same strip and the same words.")
