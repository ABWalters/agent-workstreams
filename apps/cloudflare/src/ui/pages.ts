// The hosted mode's two sign-in pages: enter an emailed code, and approve whoever asks. Everything
// after that is the shared viewer (worker/viewer.ts).
import { type Asking, asking } from "./clients.ts"
import { IMPORT_SCRIPT } from "./import-script.ts"
import { LOGIN_SCRIPT } from "./login-script.ts"
import { STYLE } from "./style.ts"

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const TURNSTILE = "https://challenges.cloudflare.com"
const DAY = 86_400_000

function page(title: string, body: string, script: string, turnstile = false): Response {
  const nonce = crypto.randomUUID()
  const html = `<!doctype html><html lang="en-GB"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Threadwrangler</title>
<style nonce="${nonce}">${STYLE}</style>
${turnstile ? `<script nonce="${nonce}" src="${TURNSTILE}/turnstile/v0/api.js" async defer></script>` : ""}
<div class="brand"><i></i>Threadwrangler</div>
<main>${body}</main>
<script type="module" nonce="${nonce}">${script}</script></html>`
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'${turnstile ? ` ${TURNSTILE}; frame-src ${TURNSTILE}` : ""}; style-src 'nonce-${nonce}'; font-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  })
}

const heading = (main: string, sub: string) =>
  `<h1 id="title">${main} <em id="sub">${sub}</em></h1>`

// The widget's public key, and how its answer is sent: the action and the header the server checks.
export type HumanCheck = { siteKey?: string; action: string; header: string }

function why(query: URLSearchParams, appClient: string): string {
  if (!query.has("client_id")) return "To open your threads."
  const who = asking(query, appClient)
  return who.app ? "To the app on your phone." : `Then you decide about ${who.name}.`
}

export function loginPage(human: HumanCheck, query: URLSearchParams, appClient: string): Response {
  const { siteKey, action, header } = human
  const widget = siteKey
    ? `<div class="cf-turnstile" data-sitekey="${escapeHtml(siteKey)}" data-action="${action}" data-appearance="interaction-only"></div>`
    : ""
  return page(
    "Sign in",
    `${heading("Sign in.", escapeHtml(why(query, appClient)))}
<form class="form" id="send" data-header="${header}"${siteKey ? ' data-check="1"' : ""}>
<label class="f">Email <input name="email" type="email" autocomplete="username" required></label>
<button class="b">Email me a code</button></form>
<form class="form" id="enter" hidden>
<div class="code"><ol aria-hidden="true">${"<li></li>".repeat(6)}</ol><input id="code" aria-label="Six-digit code" inputmode="numeric" autocomplete="one-time-code"></div>
<div class="row"><button type="button" class="lk" id="resend">Email me a new code</button><button type="button" class="lk" id="change">Change email</button></div>
</form>
<div class="form">${widget}<p class="msg" id="note" role="status"></p>
<button type="button" class="b" id="again" hidden>Email me a new code</button></div>`,
    LOGIN_SCRIPT,
    !!siteKey,
  )
}

export function importPage(): Response {
  return page(
    "Import threads",
    `${heading("Import threads.", "From a local server's export file.")}
<div class="form"><label class="f">Export file <input id="file" type="file" accept="application/json"></label>
<p class="msg" id="note" role="status">The server checks the file first. Nothing is written until you press Import.</p>
<button class="b" id="go" hidden>Import</button></div>
<ul id="list"></ul>`,
    IMPORT_SCRIPT,
  )
}

const can = (mark: string, text: string) => `<li class="can"><span>${mark}</span>${text}</li>`

function permissions(who: Asking): string {
  const [yes, no] = who.app
    ? [["Read every thread", "Answer and approve as you"], ["Let anyone else in"]]
    : [
        [
          "Read every thread, with your answers, comments and pictures",
          "Write, rename, archive and delete threads",
        ],
        ["Answer or approve anything as you", "Let anyone else in"],
      ]
  return `<h2>It can</h2><ul>${yes.map((t) => can("✓", t)).join("")}</ul>
<h2>It cannot</h2><ul>${no.map((t) => can("✕", t)).join("")}</ul>`
}

export function consentPage(query: URLSearchParams, appClient: string, now = Date.now()): Response {
  const who = asking(query, appClient)
  const name = escapeHtml(who.name)
  const last = new Date(now + 90 * DAY).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  })
  return page(
    "Allow access",
    `${heading(`Let ${name} in?`, "Only if you just started this.")}
<div class="who"><i>&gt;_</i><span>Identified by <b>${escapeHtml(who.identifiedBy)}</b><small>Goes back to ${escapeHtml(who.returnsTo)}</small></span></div>
${permissions(who)}
<p class="msg ends">Ends after 14 days unused, and on ${last} at the latest.</p>
<form id="consent" class="act"><button class="b" value="yes">Allow${who.app ? "" : ` ${name}`}</button><button class="b o" value="no">Refuse</button></form>
<p class="msg" id="note" role="status"></p>`,
    `const oauth = location.search.includes("sig=") ? { oauth_query: location.search.slice(1) } : {}
document.getElementById("consent").addEventListener("submit", async (event) => {
  event.preventDefault()
  const res = await fetch("/api/auth/oauth2/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accept: event.submitter.value === "yes", ...oauth }) })
  const data = await res.json().catch(() => ({}))
  if (res.ok) location.assign(data.url ?? data.redirect_uri)
  else document.getElementById("note").textContent = "That did not work. Start again from the program that asked."
})`,
  )
}
