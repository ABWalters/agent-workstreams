const $ = (id) => document.getElementById(id)
const CHOICES = {
  flow: [["2", "2. Passkey, code first time"], ["1", "1. Email code only"], ["3", "3. All in the app"]],
  dev: [["phone", "iPhone app"], ["desk", "Computer"]],
  from: [["first", "First time"], ["again", "Signing in again"], ["agent", "An agent asks"], ["ended", "Sign-in ended"]],
  bad: [["bot", "Bot check asks"], ["blocked", "Bot check is blocked"], ["old", "Code expires"], ["none", "Nothing"]],
}
const pick = { flow: "2", dev: "phone", from: "first", bad: "none" }
let s, screen, timer, clock

const agent = () => pick.from === "agent"
const known = () => pick.from !== "first"
const GOOD = "482913"

function start() {
  clearTimeout(timer)
  clearInterval(clock)
  s = { hub: "", email: known() ? MAIL : "", code: "", tries: 0, passkey: pick.flow !== "1" && known() }
  if (pick.dev === "phone") {
    if (pick.from === "first") return go("welcome")
    if (agent() || pick.flow === "3") return go(signIn())
    s.ended = pick.from === "ended"
    return go("hosted")
  }
  go(pick.from === "ended" ? "expiredWeb" : signIn())
}
const signIn = () => {
  if (pick.flow === "3" && pick.dev === "phone") return s.passkey ? "nPass" : "nEmail"
  return s.passkey ? "passkey" : "email"
}
function go(next, patch = {}) {
  screen = next
  Object.assign(s, patch)
  draw()
}
const later = (ms, run) => {
  clearTimeout(timer)
  timer = setTimeout(run, ms)
}
function draw() {
  const desk = pick.dev === "desk"
  $("stage").innerHTML = S[screen]({ ...s, desk, agent: agent() })
  fit()
  const field = $("stage").querySelector("#code") ?? $("stage").querySelector("#hub,#email")
  if (field && !s.busy && !matchMedia("(pointer:coarse)").matches) {
    field.focus({ preventScroll: true })
    if (field.id !== "email") field.setSelectionRange(field.value.length, field.value.length)
  }
  tip()
}
function fit() {
  const frame = $("stage").firstElementChild
  frame.style.zoom = Math.min(1, $("stage").clientWidth / (pick.dev === "desk" ? 1120 : 390))
}
function tip() {
  const t = {
    welcome: "The official hub is the default, so there is no address to enter.",
    hub: `Type <b>${OWN}</b> (own Cloudflare) or <b>${DESKHUB}</b> (own computer). Any other address is not found.`,
    email: "Any address works here.",
    code: `The code is <b>${GOOD}</b>. Tap the suggestion, paste, or type a wrong one three times.`,
    nCode: `The code is <b>${GOOD}</b>.`,
    offer: "Shown once, straight after a code sign-in, while the session is fresh.",
    consent: "Agents only. The app does not get this page: signing in for it is the yes.",
  }
  $("tip").innerHTML = t[screen] ?? "Every button on the screen works."
}
function sent() {
  clearInterval(clock)
  go(pick.flow === "3" && pick.dev === "phone" ? "nCode" : "code", { busy: false, bot: "", code: "", err: "", tries: 0, wait: 59 })
  if (pick.bad === "old") later(2500, () => go(screen, { err: "old", code: "" }))
  clock = setInterval(() => {
    s.wait = Math.max(0, s.wait - 1)
    const link = $("stage").querySelector('[data-go="resend"].lk')
    if (!link) return
    link.textContent = s.wait ? `New code in 0:${String(s.wait).padStart(2, "0")}` : "Email me a new code"
    link.disabled = s.wait > 0
  }, 1000)
}
function finish() {
  Object.assign(s, { busy: false, ended: false })
  if (agent()) return go("consent")
  go(pick.dev === "desk" ? "webhome" : "home")
}
function type(value) {
  if (s.busy) return
  const code = value.replace(/\D/g, "").slice(0, 6)
  go(screen, { code, err: "", shake: false })
  if (code.length < 6) return
  clearTimeout(timer)
  go(screen, { busy: true })
  later(550, () => {
    s.busy = false
    if (code === GOOD) return pick.flow === "2" && !s.passkey && !agent() ? go("offer") : finish()
    const tries = s.tries + 1
    go(screen, { tries, code: "", shake: true, left: 3 - tries, err: tries >= 3 ? "used" : "wrong" })
  })
}
const DO = {
  connect() {
    if (!s.hub.trim()) return
    go("hub", { busy: true, err: "" })
    later(700, () => {
      s.busy = false
      const host = s.hub.replace(/^https:\/\//, "").replace(/\/$/, "")
      if (host === DESKHUB) return go("local")
      if (host === OWN) return go(signIn(), { own: true })
      go("hub", { err: "down" })
    })
  },
  send() {
    const field = $("stage").querySelector("#email")
    if (field && !field.reportValidity()) return
    if (!s.email) return field?.focus()
    if (pick.bad === "bot" && !s.bot) return go("email", { bot: "ask" })
    if (pick.bad === "blocked" && s.bot !== "blocked") return go("email", { bot: "blocked" })
    go(screen, { busy: true, bot: s.bot === "blocked" ? "" : s.bot })
    later(600, sent)
  },
  human: () => go(screen, { bot: "ok" }),
  resend: () => sent(),
  fill: () => type(GOOD),
  paste: () => type(GOOD),
  "open-sheet": () => go(signIn()),
  welcome: () => go("welcome"),
  "open-official": () => go(signIn(), { own: false, local: false }),
  "open-own": () => go(signIn(), { own: true, local: false }),
  "home-official": () => go("home", { own: false, local: false }),
  cancel: () => (agent() ? start() : go(s.own || s.ended ? "hosted" : "welcome")),
  "add-passkey": () => go("add"),
  "use-passkey": () => go(pick.flow === "3" && pick.dev === "phone" ? "nPass" : "use"),
  done() {
    if (screen === "add") s.passkey = true
    finish()
  },
  email: () => go("email", { err: "", code: "", bot: "" }),
  "n-email": () => go("nEmail"),
  "home-local": () => go("home", { local: true, own: false }),
  "ask-out": () => go("settings", { out: true }),
  settings: () => go("settings", { out: false }),
  out: () => go(s.own ? "hosted" : "welcome", { out: false, ended: false, code: "" }),
  home: () => go("home"),
  hub: () => go("hub", { hub: "", err: "", local: false }),
  switch: () => go("switch"),
  account: () => go("settings"),
  allow: () => go("connected", { refused: false }),
  refuse: () => go("connected", { refused: true }),
  x: () => screen === "expiredWeb" && go(signIn()),
}
const stage = $("stage")
stage.addEventListener("click", (e) => {
  // Outside a system sheet: closes it.
  if (e.target.className === "scrim") {
    const back = { use: ["passkey", { err: 1 }], add: ["offer"], nPass: ["nEmail"], switch: ["settings"], settings: ["settings", { out: false }] }[screen]
    if (back) go(...back)
    return
  }
  const b = e.target.closest("button")
  if (!b) return
  if (b.dataset.key) return type(b.dataset.key === "del" ? s.code.slice(0, -1) : s.code + b.dataset.key)
  DO[b.dataset.go]?.()
})
stage.addEventListener("submit", (e) => {
  e.preventDefault()
  DO.send()
})
stage.addEventListener("keydown", (e) => e.key === "Enter" && e.target.id === "hub" && DO.connect())
stage.addEventListener("input", (e) => {
  const { id, value } = e.target
  if (id === "code") type(value)
  if (id === "email") s.email = value
  if (id === "hub") {
    s.hub = value
    stage.querySelector('[data-go="connect"]').disabled = !value.trim()
  }
})
function choices() {
  if (pick.flow === "3") pick.dev = "phone"
  for (const [key, list] of Object.entries(CHOICES)) {
    $(key).innerHTML = list
      .map(([v, label]) => `<button class="opt" aria-pressed="${pick[key] === v}" data-v="${v}" ${key === "dev" && v === "desk" && pick.flow === "3" ? "disabled" : ""}>${label}</button>`)
      .join("")
  }
}
for (const key of Object.keys(CHOICES)) {
  $(key).addEventListener("click", (e) => {
    const v = e.target.dataset.v
    if (!v) return
    pick[key] = v
    choices()
    start()
  })
}
addEventListener("resize", fit)
choices()
start()
