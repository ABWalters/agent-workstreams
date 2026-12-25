// Every screen once, as a function of its state. board.html draws them still; prototype.html
// draws them live. `data-go` names what a control does; only the prototype listens.
const HUB = "hub.example.com"
// The person's own: a hosted one and one on their computer. HUB is the official one.
const OWN = "threads.example.org"
const DESKHUB = "desk.example.net"
const MAIL = "you@example.com"
let uid = 0

const orb = (s = 22) => {
  const u = `o${uid++}`
  const blob = (n) =>
    `<radialGradient id="${u}${n}"><stop offset="0" stop-color="var(--orb-${n})"/><stop offset=".55" stop-color="var(--orb-${n})" stop-opacity=".75"/><stop offset="1" stop-color="var(--orb-${n})" stop-opacity="0"/></radialGradient>`
  return `<svg class="orb" width="${s}" height="${s}" viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="${u}c"><circle cx="24" cy="24" r="23"/></clipPath>${["sky", "violet", "ice"].map(blob).join("")}<linearGradient id="${u}s" x1=".15" y1=".1" x2=".85" y2=".95"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="var(--orb-ink)" stop-opacity=".38"/></linearGradient></defs><g clip-path="url(#${u}c)"><circle cx="24" cy="24" r="23" fill="var(--orb-cobalt)"/><circle cx="12" cy="14" r="25" fill="url(#${u}sky)"/><circle cx="38" cy="34" r="21" fill="url(#${u}violet)"/><circle cx="31" cy="8" r="15" fill="url(#${u}ice)" opacity=".55"/><circle cx="24" cy="24" r="23" fill="url(#${u}s)"/></g></svg>`
}
const ic = (d, s = 18) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const I = {
  lock: ic('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 13),
  yes: ic('<path d="m5 12 5 5 9-10"/>'),
  no: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
  key: ic('<circle cx="8" cy="9" r="4.5"/><path d="M11.5 12 19 19.5M16 16.5l2.5-2.5"/>', 20),
  back: ic('<path d="m15 5-7 7 7 7"/>', 20),
  term: ic('<path d="m5 8 4 4-4 4M12 17h7"/>', 22),
}
const brand = `<div class="brand">${orb()}Threadwrangler</div>`
const sb = `<div class="sb"><span>9:41</span><i></i></div>`
const btn = (label, go, o = {}) =>
  `<button type="button" class="b ${o.quiet ? "o" : ""}" data-go="${go}" ${o.off ? "disabled" : ""}>${o.icon ?? ""}${label}</button>`
const link = (label, go, off) =>
  `<button type="button" class="lk" data-go="${go}" ${off ? "disabled" : ""}>${label}</button>`
const h = (a, b) => `<h2>${a}${b ? ` <em>${b}</em>` : ""}</h2>`

// ---- frames
const native = (body, over = "") => `<div class="phone ui">${sb}<div class="nat">${body}</div>${over}</div>`
const inSheet = (body, o = {}) =>
  `<div class="phone ui under">${sb}<div class="sheet"><div class="addr">${o.agent ? "<b></b>" : '<button type="button" data-go="cancel">Cancel</button>'}<span>${I.lock}${o.own ? OWN : HUB}</span><b></b></div><div class="pg ${o.scroll ? "sc" : ""}">${brand}<div class="col">${body}</div></div></div>${o.over ?? ""}</div>`
const inTab = (body, o = {}) =>
  `<div class="desk ui"><div class="tabs"><i></i><i></i><i></i><span>${I.lock}${HUB}</span></div><div class="pg">${o.bare ? "" : brand}<div class="${o.cls ?? "col"}">${body}</div>${o.over ?? ""}</div></div>`
const web = (body, s) => (s.desk ? inTab(body, s) : inSheet(body, s))

// ---- parts
const codeField = (s) => {
  const v = s.code ?? ""
  const on = Math.min(v.length, 5)
  const cls = s.err === "wrong" ? "err" : s.err === "old" || s.err === "used" ? "old" : ""
  const lit = !cls && v.length < 6 && !s.busy
  return `<div class="code ${cls} ${s.shake ? "shake" : ""}"><ol aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((i) => `<li class="${lit && i === on ? "on" : ""}">${v[i] ?? ""}</li>`).join("")}</ol><input id="code" aria-label="Six-digit code" inputmode="numeric" autocomplete="one-time-code" value="${v}"></div>`
}
const pad = (s) =>
  `<div class="pad">${s.suggest === false ? '<div class="sug"></div>' : '<button type="button" class="sug" data-go="fill">From Mail <b>482913</b></button>'}<div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-key="${n}">${n}</button>`).join("")}<button type="button" class="x" data-go="paste">Paste</button><button type="button" data-key="0">0</button><button type="button" class="x" data-key="del" aria-label="Delete">${ic('<path d="M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4"/>', 24)}</button></div></div>`
const who = (s) => (s.desk ? "Claude Code" : "Claude")
const why = (s) =>
  s.agent ? `Then you decide about ${who(s)}.` : s.desk ? "To open your threads." : "To the app on this iPhone."

const S = {}

// ---- the app's own screens (React Native)
S.welcome = () =>
  native(
    `${brand}<div style="height:34px"></div>${h("Your agents’ questions, in one place.", "Answer when it suits you.")}
<div class="foot">${btn("Sign in", "open-official")}<button type="button" class="lk mid" data-go="hub">Use my own hub</button></div>`,
  )
S.hub = (s = {}) =>
  native(
    `<div class="nav"><button type="button" data-go="welcome" aria-label="Back">${I.back}</button></div>${h("Where is your own hub?")}
<div class="form"><div class="fld ${s.err ? "err" : ""}"><label for="hub">Hub address</label><input id="hub" inputmode="url" autocapitalize="none" autocomplete="off" placeholder="${OWN}" value="${s.hub ?? ""}"></div>
${s.err ? `<p class="msg bad" role="alert">No hub answered at ${s.hub}. Check the address, and that this iPhone is on the hub’s network.</p>` : ""}</div>
${s.err ? "" : `<div class="kinds"><div><b>On your own computer</b>Over your tailnet or local network. No sign-in.</div><div><b>On your own Cloudflare</b>You sign in with your email.</div></div>`}
<div class="foot">${btn(s.busy ? '<i class="spin"></i>Looking for the hub' : s.err ? "Try again" : "Connect", "connect", { off: s.busy || (!s.hub && !s.show) })}</div>`,
  )
S.local = () =>
  native(
    `${brand}<div style="height:34px"></div>${h("Found your hub.", "It has no sign-in.")}
<div class="found"><b>${DESKHUB}</b>Anyone who can reach this address can read your threads and answer for you. Keep it on a private network.</div>
<div class="foot">${btn("Open hub", "home-local")}${link("Use another address", "hub")}</div>`,
  )
S.hosted = (s = {}) =>
  native(
    `${brand}<div style="height:34px"></div>${s.ended ? h("Your sign-in ended.", "Sign in to carry on.") : h("Found your hub.", "Sign in on its own page.")}
<div class="found">${s.own ? `<b>${OWN}</b>` : ""}${s.ended ? "You were signed in for 90 days, the longest a sign-in lasts. What you had typed is still on this iPhone." : "The app never sees your code or passkey."}</div>
<div class="foot">${btn("Sign in", "open-sheet")}${link("Use another hub", "switch")}</div>`,
  )
const homeBody = (s) =>
  `${s.bare ? "" : `<div class="row2">${brand}<button type="button" class="pbtn" data-go="settings">Settings</button></div><div style="height:28px"></div>`}${h("2 need you.", "3 moving.")}
<div class="card"><b>Move the image cache</b>Which of the two buckets should keep the originals?<br><span class="tag">Waiting on you</span></div><div class="card"><b>Weekly report layout</b>Two charts are ready to compare.<br><span class="tag">Waiting on you</span></div>`
S.home = (s = {}) => native(homeBody(s))
S.settings = (s = {}) =>
  native(
    `<div class="nav"><button type="button" data-go="home" aria-label="Back">${I.back}</button>Settings</div>
<div class="sec"><p class="t">Hub</p>
<button type="button" class="r" data-go="switch"><span>${s.local ? DESKHUB : s.own ? OWN : "Official hub"}<small>${s.local ? "Your own, no sign-in" : s.own ? "Your own, connected" : "Connected"}</small></span><em>Change</em></button></div>
${s.local ? "" : `<div class="sec"><p class="t">Sign-in</p>
<div class="r"><span>${MAIL}<small>Signed in on this iPhone until 25 March</small></span></div>
<button type="button" class="r" data-go="account"><span>Passkeys and agents<small>Opens the hub’s page</small></span><em>Open</em></button>
<button type="button" class="r bad" data-go="ask-out"><span>Sign out</span></button></div>`}`,
    s.out
      ? `<div class="scrim"></div><div class="low">${h("Sign out on this iPhone?")}<p class="msg">Your threads stay on the hub. Your agents stay connected.</p>${btn("Sign out", "out")}${btn("Stay signed in", "settings", { quiet: true })}</div>`
      : "",
  )
S.switch = () =>
  native(
    homeBody({}),
    `<div class="scrim"></div><div class="low">${h("Your hubs")}<div>
<button type="button" class="r" data-go="home-official"><span>Official hub<small>Signed in</small></span><span class="tick">${I.yes}</span></button>
<button type="button" class="r" data-go="home-local"><span>${DESKHUB}<small>Your own, no sign-in</small></span></button>
<button type="button" class="r" data-go="open-own"><span>${OWN}<small>Your own, sign-in ended</small></span><em>Sign in</em></button></div>
${btn("Add your own hub", "hub", { quiet: true })}</div>`,
  )

// ---- the hub's pages (HTML): the same page in the app's sheet and in a browser tab
S.email = (s = {}) =>
  web(
    `${h("Sign in.", why(s))}
<form class="form" data-go="send"><div class="fld"><label for="email">Email</label><input id="email" type="email" autocomplete="username webauthn" value="${s.email ?? ""}"></div>
${s.bot === "ask" ? `<button type="button" class="bot" data-go="human"><i></i>Verify you are human<small>Cloudflare</small></button>` : ""}
${s.bot === "ok" ? `<div class="bot"><i>${I.yes}</i>Done<small>Cloudflare</small></div>` : ""}
${s.bot === "blocked" ? `<p class="msg bad" role="alert">The bot check did not load. A content blocker often stops it. Allow challenges.cloudflare.com, then try again.</p>` : ""}
${btn(s.busy ? '<i class="spin"></i>Sending' : s.bot === "blocked" ? "Try again" : "Email me a code", "send", { off: s.busy || s.bot === "ask" })}
${s.bot === "ask" ? '<p class="msg">One extra check before the hub sends email.</p>' : ""}</form>`,
    s,
  )
S.code = (s = {}) => {
  const note = {
    wrong: `<p class="msg bad" role="alert">That code did not work. ${s.left === 1 ? "One try left." : "Two tries left."}</p>`,
    old: `<p class="msg bad" role="alert">That code has expired. Codes last 5 minutes.</p>`,
    used: `<p class="msg bad" role="alert">Three wrong tries, so that code is spent.</p>`,
    many: `<p class="msg bad" role="alert">Too many requests. Wait a few minutes, then ask for a new code.</p>`,
  }[s.err]
  const dead = s.err === "old" || s.err === "used"
  return web(
    `${h("Check your email.", s.err === "old" || s.err === "used" || s.err === "many" ? "" : "Your code works until 9:46.")}
<div class="form">${codeField(s)}
${note ?? `<p class="msg">${s.busy ? "Signing in" : `If <b>${s.email || MAIL}</b> can sign in here, the code is there now. Look in spam too.`}</p>`}
${dead ? btn("Email me a new code", "resend") : `<div class="row2">${link(s.wait ? `New code in 0:${String(s.wait).padStart(2, "0")}` : "Email me a new code", "resend", !!s.wait || s.err === "many")}${link("Change email", "email")}</div>`}</div>`,
    { ...s, over: s.desk || dead ? "" : pad(s) },
  )
}
S.offer = (s = {}) =>
  web(
    `${h("You’re signed in.", "Skip the email next time?")}
<div class="form"><p class="msg">A passkey signs you in with your face, fingerprint or device passcode. It is kept in your password manager and works on your other devices.</p>
${btn("Add a passkey", "add-passkey", { icon: I.key })}${btn("Not now", "done", { quiet: true })}
<p class="msg">Email codes keep working either way.</p></div>`,
    s,
  )
const sysSheet = (title, text, go) =>
  `<div class="scrim"></div><div class="sys">${orb(44)}<b>${title}</b><p>${text}</p>${btn("Continue", go)}</div>`
S.add = (s = {}) =>
  S.offer({ ...s, over: sysSheet("Create a passkey?", `For ${s.own ? OWN : HUB}, as ${MAIL}`, "done") })
S.passkey = (s = {}) =>
  web(
    `${h("Sign in.", why(s))}
<div class="form">${s.err ? `<p class="msg bad" role="alert">No passkey was used. Try again, or get a code by email.</p>` : ""}${btn("Use a passkey", "use-passkey", { icon: I.key })}${btn("Email me a code instead", "email", { quiet: true })}</div>`,
    s,
  )
S.use = (s = {}) =>
  S.passkey({ ...s, over: sysSheet("Use your passkey?", `Sign in to ${s.own ? OWN : HUB} as ${MAIL}`, "done") })

const li = (icon, t) => `<li>${icon}<span>${t}</span></li>`
S.consent = (s = {}) =>
  web(
    `${h(`Let ${who(s)} in?`, "Only if you just started this.")}
<div class="who"><span class="mk">${I.term}</span><span>Identified by <b style="font-weight:600">claude.ai</b><small>Goes back to ${s.desk ? "a program on this computer (localhost)" : "claude.ai"}</small></span></div>
<div class="can"><div><h3>It can</h3><ul>${li(I.yes, "Read every thread, with your answers, comments and pictures")}${li(I.yes, "Write, rename, archive and delete threads")}${li(I.yes, "Send you notifications")}</ul></div>
<div><h3>It cannot</h3><ul>${li(I.no, "Answer or approve anything as you")}${li(I.no, "Let anyone else in")}</ul></div></div>
<p class="msg" style="margin-top:14px">Ends after 14 days unused, and on 25 March at the latest.</p>
<div class="act">${btn(`Allow ${who(s)}`, "allow")}${btn("Refuse", "refuse", { quiet: true })}</div>`,
    { ...s, cls: "col wide", scroll: true },
  )
S.connected = (s = {}) =>
  web(
    s.refused
      ? `${h("Refused.", `${who(s)} got nothing.`)}<p class="msg" style="margin-top:18px">You can close this tab. Start again from ${who(s)} if you change your mind.</p>`
      : `${h(`${who(s)} is connected.`, "Go back to it.")}<p class="msg" style="margin-top:18px">You can close this tab. To disconnect it later, open Sign-ins on your hub.</p>`,
    s,
  )
S.account = () =>
  inTab(
    `${h("Sign-ins.", `As ${MAIL}`)}<div class="g"><div class="sec"><p class="t">Agents</p>
<div class="r"><span>Claude Code<small>Last used today, ends 25 March</small></span><button type="button" class="pbtn" data-go="x">Disconnect</button></div>
<div class="r"><span>OpenCode<small>Last used 3 days ago, ends 2 March</small></span><button type="button" class="pbtn" data-go="x">Disconnect</button></div></div>
<div class="sec"><p class="t">Browsers and apps</p>
<div class="r"><span>This browser<small>Ends 8 January</small></span><button type="button" class="pbtn" data-go="x">Sign out</button></div>
<div class="r"><span>iPhone app<small>Last used today, ends 25 March</small></span><button type="button" class="pbtn" data-go="x">Sign out</button></div></div>
<div class="sec"><p class="t">Passkeys</p><div class="r"><span>iCloud Keychain<small>Added today</small></span><button type="button" class="pbtn" data-go="x">Remove</button></div></div>
<div class="sec"><p class="t">Lost a device?</p><button type="button" class="r bad" data-go="x"><span>Sign everyone out<small>Every browser, app and agent, and you here</small></span></button></div></div>`,
    { cls: "acc" },
  )
S.expiredWeb = () =>
  inTab(
    `${h("Move the image cache")}<p class="lede">Both buckets are ready. The copy starts once you choose one.</p><div class="opts"><p>Which bucket should keep the originals?</p><label><i class="y"></i>The new one, in the same region</label><label><i></i>The old one, until March</label></div>`,
    {
      cls: "thr",
      over: `<div class="ended" role="alert"><span><b style="font-weight:600">Your sign-in ended.</b><small>Your answer is kept in this browser. Sign in to send it.</small></span>${btn("Sign in", "x")}</div>`,
    },
  )
S.webhome = () => inTab(homeBody({ bare: true }), { cls: "thr" })

// ---- flow 3 only: the same steps drawn by the app
S.nEmail = (s = {}) =>
  native(
    `${brand}<div style="height:34px"></div>${h("Sign in.", s.own ? OWN : "")}<div class="form"><div class="fld"><label>Email</label><input id="email" type="email" value="${s.email ?? MAIL}"></div><button type="button" class="bot" data-go="human"><i>${s.bot === "ok" ? I.yes : ""}</i>${s.bot === "ok" ? "Done" : "Verify you are human"}<small>web view</small></button></div><div class="foot">${btn("Email me a code", "send", { off: s.bot !== "ok" })}${link("Use another hub", "hub")}</div>`,
  )
S.nCode = (s = {}) =>
  native(
    `${brand}<div style="height:34px"></div>${h("Check your email.", "Your code works until 9:46.")}<div class="form">${codeField(s)}<p class="msg ${s.err ? "bad" : ""}">${s.err ? "That code did not work." : `Sent to ${s.email || MAIL}.`}</p></div>`,
    pad(s),
  )
S.nPass = (s = {}) =>
  native(
    `${brand}<div style="height:34px"></div>${h("Sign in.", s.own ? OWN : "")}<div class="foot">${btn("Use a passkey", "use-passkey", { icon: I.key })}${btn("Email me a code instead", "n-email", { quiet: true })}</div>`,
    sysSheet("Use your passkey?", `Sign in as ${MAIL}`, "done"),
  )
