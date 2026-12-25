// The app's side of the hosted hub's OAuth sign-in: authorization code with PKCE. Pure, so it is
// tested without a device. The hub's half is apps/cloudflare/src/auth/app-client.ts.

export const REDIRECT = "threadwrangler://oauth/callback"
export const SCOPE = "app offline_access"

// `since` is when the owner signed in; renewals keep it.
export type Tokens = { access: string; refresh: string; expiresAt: number; since?: number }

export const clientId = (origin: string) => `${origin}/oauth/app-client.json`
export const tokenUrl = (origin: string) => `${origin}/api/auth/oauth2/token`
export const revokeUrl = (origin: string) => `${origin}/api/auth/oauth2/revoke`
const resource = (origin: string) => `${origin}/api`

export const form = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&")

export const base64url = (base64: string) =>
  base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")

export const authorizeUrl = (origin: string, challenge: string, state: string) =>
  `${origin}/api/auth/oauth2/authorize?${form({
    response_type: "code",
    client_id: clientId(origin),
    redirect_uri: REDIRECT,
    scope: SCOPE,
    resource: resource(origin),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })}`

// The code the hub sent back, only if it answers the request this app made.
export function codeFrom(callback: string, origin: string, state: string): string {
  const url = new URL(callback)
  const issuer = url.searchParams.get("iss")
  if (url.searchParams.get("state") !== state || (issuer && issuer !== `${origin}/api/auth`)) {
    throw new Error("The sign-in answer did not match. Try again.")
  }
  const code = url.searchParams.get("code")
  if (!code) throw new Error("The server did not allow the sign-in.")
  return code
}

export const exchangeForm = (origin: string, code: string, verifier: string) =>
  form({
    grant_type: "authorization_code",
    client_id: clientId(origin),
    redirect_uri: REDIRECT,
    code,
    code_verifier: verifier,
    resource: resource(origin),
  })

export const refreshForm = (origin: string, refresh: string) =>
  form({
    grant_type: "refresh_token",
    client_id: clientId(origin),
    refresh_token: refresh,
    resource: resource(origin),
  })

export function readTokens(body: unknown, now: number): Tokens | null {
  const b = body as Record<string, unknown> | null
  if (typeof b?.access_token !== "string" || typeof b.refresh_token !== "string") return null
  const seconds = typeof b.expires_in === "number" ? b.expires_in : 0
  return { access: b.access_token, refresh: b.refresh_token, expiresAt: now + seconds * 1000 }
}

// A hub that serves the app's client document is a hosted one.
export const isHostedDocument = (origin: string, body: unknown) =>
  (body as { client_id?: unknown } | null)?.client_id === clientId(origin)
