// Wiring only: builds the adapters from the environment and picks one per path.
import { waitUntil } from "cloudflare:workers"
import type { HubPort } from "@status-hub/rules"
import { type Auth, createAuth } from "../auth/auth.ts"
import { cloudflareSender } from "../auth/cloudflare-sender.ts"
import { devSender } from "../auth/dev-sender.ts"
import { sessionOwner, withAgent } from "../auth/identity.ts"
import { serveAuth } from "../auth/surface.ts"
import { createApi } from "../http/app.ts"
import { consentPage, loginPage } from "../ui/pages.ts"
import type { Env } from "./env.ts"
import { PRINCIPAL_HEADER } from "./hub-object.ts"
import { isFile, isPage, viewerPage } from "./viewer.ts"

export { HubObject } from "./hub-object.ts"

// Building Better Auth costs database reads, so there is one per environment in an isolate. It is
// shared only once it has started: a request may not wait on a promise that another request made.
const auths = new WeakMap<Env, Auth>()
async function authFor(env: Env): Promise<Auth> {
  const known = auths.get(env)
  if (known) return known
  const sender = __DEV_SENDER__ ? devSender : cloudflareSender(env.EMAIL, env.EMAIL_FROM)
  const auth = createAuth(env, sender, waitUntil)
  await auth.$context
  auths.set(env, auth)
  return auth
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const auth = await authFor(env)
    const stub = env.HUB.get(env.HUB.idFromName("hub"))

    if (path.startsWith("/api/auth/") || path.startsWith("/.well-known/")) {
      return serveAuth(auth, request)
    }
    if (path === "/mcp") {
      // A browser page on another origin cannot drive MCP.
      const origin = request.headers.get("origin")
      if (origin && origin !== env.PUBLIC_ORIGIN) return new Response("Forbidden", { status: 403 })
      return withAgent(auth, env, async (authorized, principal) => {
        const forwarded = new Request(authorized)
        forwarded.headers.delete("authorization")
        forwarded.headers.set(PRINCIPAL_HEADER, principal)
        return stub.fetch(forwarded)
      })(request)
    }
    if (path.startsWith("/api/")) {
      const hub: HubPort = {
        list: async () => stub.list(),
        home: async () => stub.home() as never,
        // The block tree is plain JSON; the RPC types cannot follow its recursion.
        view: async (workstream) => stub.view(workstream) as never,
        create: async (body, owner) => stub.create(body, owner),
        reply: async (workstream, body) => stub.reply(workstream, body),
      }
      const owner = (incoming: Request) => sessionOwner(auth, env, incoming)
      return createApi({ hub, owner, origin: env.PUBLIC_ORIGIN }).fetch(request)
    }
    if (request.method !== "GET") return new Response("Not found", { status: 404 })
    if (path === "/login") return loginPage()
    if (path === "/consent") return consentPage(url.searchParams)
    if (isFile(path)) return env.ASSETS.fetch(request)
    if (isPage(path)) {
      if (await sessionOwner(auth, env, request)) {
        return viewerPage(env.ASSETS, env.PUBLIC_ORIGIN)
      }
      return Response.redirect(`${env.PUBLIC_ORIGIN}/login`, 302)
    }
    return new Response("Not found", { status: 404 })
  },
} satisfies ExportedHandler<Env>
