// The hosted mode's three small pages: sign in, approve an agent, and reply. No build step and no
// framework yet; the full viewer is not ported.
import { ROUTES } from "@status-hub/contract"

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const TURNSTILE = "https://challenges.cloudflare.com"

function page(title: string, body: string, script: string, turnstile = false): Response {
  const nonce = crypto.randomUUID()
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
${turnstile ? `<script nonce="${nonce}" src="${TURNSTILE}/turnstile/v0/api.js" async defer></script>` : ""}
<main><h1>${title}</h1>${body}<p id="note" role="status"></p></main>
<script type="module" nonce="${nonce}">
const note = (text) => (document.getElementById("note").textContent = text)
const post = async (url, body, headers = {}) => {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error_description ?? data.error ?? "Failed")
  return data
}
const oauth = location.search.includes("sig=") ? { oauth_query: location.search.slice(1) } : {}
const onSubmit = (id, run) => document.getElementById(id)?.addEventListener("submit", (event) => {
  event.preventDefault()
  run(new FormData(event.target), event.submitter).catch((error) => note(error.message))
})
${script}
</script></html>`
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'${turnstile ? ` ${TURNSTILE}; frame-src ${TURNSTILE}` : ""}; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  })
}

// The widget's public key, and how its answer is sent: the action and the header the server checks.
export type HumanCheck = { siteKey?: string; action: string; header: string }

export const loginPage = ({ siteKey, action, header }: HumanCheck) =>
  page(
    "Sign in",
    `<form id="send"><label>Email <input name="email" type="email" required></label> ${siteKey ? `<div class="cf-turnstile" data-sitekey="${escapeHtml(siteKey)}" data-action="${action}"></div>` : ""}<button>Send code</button></form>
<form id="verify"><label>Code <input name="otp" inputmode="numeric" autocomplete="one-time-code" required></label> <button>Sign in</button></form>`,
    `let email = ""
onSubmit("send", async (form) => {
  email = form.get("email")
  const token = form.get("cf-turnstile-response") ?? ""
  // A token works once.
  await post("/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" }, { "${header}": token }).finally(() => window.turnstile?.reset())
  note("If that address may sign in, a code is on its way.")
})
onSubmit("verify", async (form) => {
  const data = await post("/api/auth/sign-in/email-otp", { email, otp: form.get("otp"), ...oauth })
  if (data.url) location.assign(data.url)
  else note("Signed in.")
})`,
    !!siteKey,
  )

export function consentPage(query: URLSearchParams): Response {
  const client = escapeHtml(query.get("client_id") ?? "unknown")
  return page(
    "Allow access",
    `<p><code>${client}</code> wants to read your answers and create workstreams.</p>
<form id="consent"><button value="yes">Allow</button> <button value="no">Refuse</button></form>`,
    `onSubmit("consent", async (_form, button) => {
  const data = await post("/api/auth/oauth2/consent", { accept: button.value === "yes", ...oauth })
  location.assign(data.url ?? data.redirect_uri)
})`,
  )
}

export const replyPage = (workstream: string) =>
  page(
    "Reply",
    `<p>Workstream <code>${escapeHtml(workstream)}</code></p>
<form id="reply"><textarea name="text" rows="4" required></textarea><br><button>Send</button></form>`,
    `onSubmit("reply", async (form) => {
  await post(${JSON.stringify(ROUTES.batches)}.replace(":workstream", location.pathname.split("/").at(-1)), {
    items: [{ kind: "reply", text: form.get("text") }],
  })
  note("Sent.")
})`,
  )
