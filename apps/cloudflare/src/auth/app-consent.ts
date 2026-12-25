// The app is not asked for consent right after the owner signed in for it, and only then: in the
// very request that checked the emailed code. Its consent is never remembered (auth.ts), so a
// browser that is already signed in gets the consent page.
//
// Why another client cannot use this: the query is signed by the hub, which verified client, redirect
// and PKCE before signing; the app's client id names a document only this hub writes, whose one
// redirect is the app's. What it cannot tell apart is another app on the same phone that uses the
// app's public id and claims its URL scheme; only an https redirect tied to the app would.
import { APP_REDIRECT, appClientId, checkAppGrant } from "./app-client.ts"
import type { Auth } from "./auth.ts"

export function isAppRequest(origin: string, query: URLSearchParams): boolean {
  const one = (name: string) => (query.getAll(name).length === 1 ? query.get(name) : null)
  if (one("client_id") !== appClientId(origin) || one("redirect_uri") !== APP_REDIRECT) return false
  if (one("response_type") !== "code" || one("code_challenge_method") !== "S256") return false
  if (query.has("prompt")) return false
  try {
    checkAppGrant(origin, {
      client_id: one("client_id"),
      scope: one("scope"),
      resource: query.getAll("resource"),
    })
    return true
  } catch {
    return false
  }
}

// `signedIn` answers the code check. Where it sends the app to the consent page, consent here.
export async function skipAppConsent(
  auth: Auth,
  origin: string,
  request: Request,
  signedIn: Response,
): Promise<Response> {
  const next = (await signedIn
    .clone()
    .json()
    .catch(() => null)) as { url?: unknown } | null
  if (!signedIn.ok || typeof next?.url !== "string") return signedIn
  const page = new URL(next.url, origin)
  if (page.origin !== origin || page.pathname !== "/consent") return signedIn
  if (!isAppRequest(origin, page.searchParams)) return signedIn
  const cookie = signedIn.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")
  const consented = await auth.handler(
    new Request(`${origin}/api/auth/oauth2/consent`, {
      method: "POST",
      headers: {
        cookie,
        origin,
        accept: "application/json",
        "content-type": "application/json",
        "cf-connecting-ip": request.headers.get("cf-connecting-ip") ?? "",
      },
      body: JSON.stringify({ accept: true, oauth_query: page.search.slice(1) }),
    }),
  )
  const granted = (await consented.json().catch(() => null)) as {
    url?: string
    redirect_uri?: string
  } | null
  const url = granted?.url ?? granted?.redirect_uri
  if (!consented.ok || !url) return signedIn
  const headers = new Headers(signedIn.headers)
  headers.delete("content-length")
  return Response.json({ redirect: true, url }, { headers })
}
