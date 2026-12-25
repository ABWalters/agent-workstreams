// The iOS app as an OAuth client. The hub serves its metadata document and answers the lookup from
// memory, so nothing is registered and nothing is fetched. Its tokens are for the viewer's API,
// with a scope and an audience of their own: an agent's token cannot answer as the user, and the
// app's cannot drive MCP.
import { APIError } from "better-auth/api"

export const APP_SCOPE = "app"
export const APP_CLIENT_PATH = "/oauth/app-client.json"
export const APP_REDIRECT = "threadwrangler://oauth/callback"

export const appClientId = (origin: string) => `${origin}${APP_CLIENT_PATH}`
export const appResource = (origin: string) => `${origin}/api`

export const appClientDocument = (origin: string) => ({
  client_id: appClientId(origin),
  client_name: "Threadwrangler app",
  redirect_uris: [APP_REDIRECT],
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
  scope: `${APP_SCOPE} offline_access`,
})

const words = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).flatMap((v) =>
    typeof v === "string" ? v.split(" ").filter(Boolean) : [],
  )

// The app's client asks for exactly its own scope and audience; nobody else asks for either.
export function checkAppGrant(origin: string, query: Record<string, unknown>): void {
  const scopes = words(query.scope)
  const resources = words(query.resource)
  const resource = appResource(origin)
  const isApp = query.client_id === appClientId(origin)
  const allowed = isApp
    ? scopes.includes(APP_SCOPE) &&
      scopes.every((s) => s === APP_SCOPE || s === "offline_access") &&
      resources.length === 1 &&
      resources[0] === resource
    : !scopes.includes(APP_SCOPE) && !resources.includes(resource)
  if (!allowed) throw new APIError("BAD_REQUEST", { error: "invalid_scope" })
}
