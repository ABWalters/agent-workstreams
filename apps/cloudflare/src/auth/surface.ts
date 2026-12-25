// The part of Better Auth that is reachable from outside. Anything not listed is a 404, so a
// plugin's other routes (registration, client management, password and email changes) do not exist.
import { skipAppConsent } from "./app-consent.ts"
import type { Auth } from "./auth.ts"

// What stands between a request for a code and a mail.
export type SendGuard = {
  origin: string
  human: (request: Request) => Promise<boolean>
  isOwner: (email: string) => boolean
  // Records one mail to the owner, or says that the budget is spent.
  takeSend: (owner: boolean) => Promise<boolean>
}

const BASE = "/api/auth"
const SEND = `POST ${BASE}/email-otp/send-verification-otp`
const SIGN_IN = `POST ${BASE}/sign-in/email-otp`
const OPEN = new Set([
  SEND,
  SIGN_IN,
  `POST ${BASE}/sign-out`,
  `GET ${BASE}/oauth2/authorize`,
  `POST ${BASE}/oauth2/token`,
  `POST ${BASE}/oauth2/consent`,
  `POST ${BASE}/oauth2/revoke`,
  `GET ${BASE}/jwks`,
])

export async function serveAuth(auth: Auth, request: Request, guard: SendGuard): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (request.method === "GET" && pathname.startsWith("/.well-known/")) return auth.handler(request)
  const route = `${request.method} ${pathname}`
  if (!OPEN.has(route)) return new Response("Not found", { status: 404 })
  if (route === SEND) return send(auth, request, guard)
  const response = await auth.handler(request)
  // One refusal for every failed sign-in: "too many attempts" would tell the owner's address
  // from any other.
  if (route === SIGN_IN && !response.ok && response.status !== 429) {
    return Response.json({ message: "That code did not work." }, { status: 400 })
  }
  return route === SIGN_IN ? skipAppConsent(auth, guard.origin, request, response) : response
}

// The same answer whatever the address: whether a mail went out is not visible.
async function send(auth: Auth, request: Request, guard: SendGuard): Promise<Response> {
  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as { type?: unknown; email?: unknown } | null
  const done = Response.json({ success: true })
  if (body?.type !== "sign-in") return done
  if (!(await guard.human(request))) {
    return Response.json({ message: "The human check failed. Try again." }, { status: 400 })
  }
  const email = String(body.email ?? "")
  const owner = guard.isOwner(email)
  // With the budget spent, the request goes on as a stranger's: no code is made or replaced, and
  // the address limit counts it the same, so the answers stay alike.
  const forwarded =
    !(await guard.takeSend(owner)) && owner
      ? new Request(request, {
          body: JSON.stringify({ type: "sign-in", email: "nobody@example.invalid" }),
        })
      : request
  const response = await auth.handler(forwarded)
  if (response.status === 429 || response.status === 403) return response
  return done
}
