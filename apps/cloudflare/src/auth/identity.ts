// Who is calling: a browser by its session cookie, an agent by its access token. Both are checked
// against the current OWNER_EMAIL, so changing it locks out what was issued before.
import { requireMcpAuth } from "@better-auth/mcp"
import { APP_SCOPE, appClientId, appResource } from "./app-client.ts"
import { type Auth, type AuthEnv, isOwnerEmail, issuer, mcpResource } from "./auth.ts"

export async function sessionOwner(
  auth: Auth,
  env: AuthEnv,
  request: Request,
): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers })
  return session && isOwnerEmail(env, session.user.email) ? session.user.id : null
}

type Serve = (request: Request, principal: string, endsAt: number) => Promise<Response>

// Runs `serve` for a good token of one audience and scope that still belongs to the owner.
function withToken(
  auth: Auth,
  env: AuthEnv,
  grant: { resource: string; scope: string; client?: string },
  serve: Serve,
): (request: Request) => Promise<Response> {
  return requireMcpAuth(
    auth,
    async (request, claims) => {
      const context = await auth.$context
      const user = claims.sub ? await context.internalAdapter.findUserById(claims.sub) : null
      const wrongClient = grant.client && claims.azp !== grant.client
      if (!user || !isOwnerEmail(env, user.email) || wrongClient) {
        return new Response("Forbidden", { status: 403 })
      }
      // `endsAt` is when the token expires, in milliseconds.
      return serve(request, user.id, (claims.exp ?? 0) * 1000)
    },
    { resource: grant.resource, issuer: issuer(env), requiredScopes: [grant.scope] },
  )
}

// An agent on /mcp. A refusal is a 401 with the discovery pointer.
export const withAgent = (auth: Auth, env: AuthEnv, serve: Serve) =>
  withToken(auth, env, { resource: mcpResource(env), scope: "hub" }, serve)

// The iOS app on the viewer's routes.
export const withApp = (auth: Auth, env: AuthEnv, serve: Serve) =>
  withToken(
    auth,
    env,
    {
      resource: appResource(env.PUBLIC_ORIGIN),
      scope: APP_SCOPE,
      client: appClientId(env.PUBLIC_ORIGIN),
    },
    serve,
  )
