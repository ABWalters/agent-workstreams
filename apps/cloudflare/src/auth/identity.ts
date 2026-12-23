// Who is calling: a browser by its session cookie, an agent by its access token. Both are checked
// against the current OWNER_EMAIL, so changing it locks out what was issued before.
import { requireMcpAuth } from "@better-auth/mcp"
import { type Auth, type AuthEnv, isOwnerEmail, issuer, mcpResource } from "./auth.ts"

export async function sessionOwner(
  auth: Auth,
  env: AuthEnv,
  request: Request,
): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers })
  return session && isOwnerEmail(env, session.user.email) ? session.user.id : null
}

// Runs `serve` for a request with a good token; otherwise answers 401 with the discovery pointer.
export function withAgent(
  auth: Auth,
  env: AuthEnv,
  // `endsAt` is when the token expires, in milliseconds.
  serve: (request: Request, principal: string, endsAt: number) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return requireMcpAuth(
    auth,
    async (request, claims) => {
      const context = await auth.$context
      const user = claims.sub ? await context.internalAdapter.findUserById(claims.sub) : null
      if (!user || !isOwnerEmail(env, user.email)) return new Response("Forbidden", { status: 403 })
      return serve(request, user.id, (claims.exp ?? 0) * 1000)
    },
    { resource: mcpResource(env), issuer: issuer(env), requiredScopes: ["hub"] },
  )
}
