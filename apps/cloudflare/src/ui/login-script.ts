// The sign-in page's behaviour: ask for a code, then enter it. The hub answers every address and
// every failed code the same way, so tries and minutes are counted here only to say what to do.
export const LOGIN_SCRIPT = String.raw`
const form = document.getElementById("send")
const step = document.getElementById("enter")
const code = document.getElementById("code")
const boxes = [...document.querySelectorAll(".code li")]
const field = document.querySelector(".code")
const note = document.getElementById("note")
const resend = document.getElementById("resend")
const again = document.getElementById("again")
const human = form.dataset.header
let email = "", tries = 0, expires = 0, wait = 0, busy = false, timer
const say = (text, bad) => { note.textContent = text; note.className = bad ? "msg bad" : "msg" }
const sent = () => {
  note.className = "msg"
  note.replaceChildren("If ", Object.assign(document.createElement("b"), { textContent: email }), " can sign in here, the code is there now. Look in spam too.")
}
const draw = () => {
  boxes.forEach((box, i) => {
    box.textContent = code.value[i] ?? ""
    box.className = i === Math.min(code.value.length, 5) && !code.disabled ? "on" : ""
  })
}
const dead = (text) => {
  field.className = "code old"
  code.value = ""
  code.disabled = true
  again.hidden = false
  document.getElementById("sub").textContent = ""
  resend.parentElement.hidden = true
  say(text, true)
  draw()
}
const tick = () => {
  wait = Math.max(0, wait - 1)
  resend.disabled = wait > 0
  resend.textContent = wait ? "New code in 0:" + String(wait).padStart(2, "0") : "Email me a new code"
  if (expires && Date.now() > expires && !code.disabled) dead("That code has expired. Codes last 5 minutes.")
}
const post = async (url, body, headers = {}) => {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.message ?? "That did not work. Try again."), { status: res.status })
  return data
}
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
// The bot check's answer. It works once, and may need the person.
const answer = async () => {
  if (!form.dataset.check) return ""
  for (let i = 0; i < 100 && !window.turnstile?.getResponse(); i++) {
    if (i > 40 && !window.turnstile) break
    await pause(250)
  }
  if (window.turnstile?.getResponse()) return window.turnstile.getResponse()
  throw new Error(window.turnstile ? "Finish the bot check above, then try again." : "The bot check did not load. A content blocker often stops it. Allow challenges.cloudflare.com, then reload.")
}
const send = async (button) => {
  if (busy) return
  busy = true
  button.disabled = true
  try {
    const token = await answer()
    await post("/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" }, { [human]: token }).finally(() => window.turnstile?.reset())
    tries = 0
    expires = Date.now() + 5 * 60000
    wait = 60
    form.hidden = true
    step.hidden = false
    again.hidden = true
    resend.parentElement.hidden = false
    field.className = "code"
    code.disabled = false
    code.value = ""
    document.getElementById("title").firstChild.textContent = "Check your email. "
    document.getElementById("sub").textContent = "Your code works until " + new Date(expires).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" }) + "."
    sent()
    clearInterval(timer)
    timer = setInterval(tick, 1000)
    tick()
    draw()
    code.focus()
  } catch (error) {
    say(error.status === 429 ? "Too many requests. Wait a few minutes, then ask for a new code." : error.message, true)
  }
  busy = false
  if (button !== resend) button.disabled = false
}
const signIn = async () => {
  if (busy) return
  busy = true
  say("Signing in")
  const oauth = location.search.includes("sig=") ? { oauth_query: location.search.slice(1) } : {}
  try {
    const data = await post("/api/auth/sign-in/email-otp", { email, otp: code.value, ...oauth })
    location.assign(data.url ?? "/")
    return
  } catch (error) {
    tries++
    if (error.status === 429) say("Too many requests. Wait a few minutes, then ask for a new code.", true)
    else if (tries >= 3) dead("Three wrong tries, so that code is spent.")
    else {
      field.className = "code err"
      say("That code did not work. " + (tries === 2 ? "One try left." : "Two tries left."), true)
    }
    code.value = ""
    draw()
  }
  busy = false
}
form.addEventListener("submit", (event) => {
  event.preventDefault()
  email = new FormData(form).get("email")
  void send(form.querySelector("button"))
})
step.addEventListener("submit", (event) => event.preventDefault())
code.addEventListener("input", () => {
  code.value = code.value.replace(/\D/g, "").slice(0, 6)
  if (code.value) field.className = "code"
  draw()
  if (code.value.length === 6) void signIn()
})
resend.addEventListener("click", () => void send(resend))
again.addEventListener("click", () => void send(again))
document.getElementById("change").addEventListener("click", () => {
  clearInterval(timer)
  location.reload()
})
`
