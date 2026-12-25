// Wiring only: builds the adapters from the environment and picks one per path.
import { waitUntil } from "cloudflare:workers"
import { APP_CLIENT_PATH, appClientDocument, appClientId } from "../auth/app-client.ts"
import { type Auth, createAuth } from "../auth/auth.ts"
import { cloudflareSender } from "../auth/cloudflare-sender.ts"
import { devSender } from "../auth/dev-sender.ts"
import { sessionAccount, withAgent, withApp } from "../auth/identity.ts"
import { mayUse } from "../auth/may-use.ts"
import { type SendGuard, serveAuth } from "../auth/surface.ts"
import { passedTurnstile, TURNSTILE_ACTION, TURNSTILE_HEADER } from "../auth/turnstile.ts"
import { createApi } from "../http/app.ts"
import { capBody, endStreamAt, secured } from "../http/limits.ts"
import { consentPage, importPage, loginPage } from "../ui/pages.ts"
import { COPY_PATH, copyOldHub } from "./copy.ts"
import type { Env } from "./env.ts"
import { font } from "./fonts.ts"
import { PRINCIPAL_HEADER } from "./hub-object.ts"
import { hubOf, sendsHub } from "./hubs.ts"
import { IMPORT_LIMIT, IMPORT_PREFIX } from "./import.ts"
import { logError } from "./log.ts"
import { isFile, isPage, viewerPage } from "./viewer.ts"

export { HubObject } from "./hub-object.ts"

function sendGuard(env: Env): SendGuard {
  return {
    // Only the dev environment may run without the check.
    human: async (request) =>
      env.TURNSTILE_SECRET
        ? passedTurnstile(request, env.TURNSTILE_SECRET, env.PUBLIC_ORIGIN)
        : __DEV_SENDER__,
    mayUse: (email) => mayUse(env, { email }),
    takeSend: async (allowed) => sendsHub(env).takeSend(allowed),
  }
}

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

// The paths there are, the methods each takes and the largest body it reads.
const ROUTES_SERVED: [RegExp, string[], number][] = [
  [/^\/api\/auth\//, ["GET", "POST"], 16 * 1024],
  [/^\/\.well-known\//, ["GET"], 0],
  [/^\/mcp$/, ["GET", "POST", "DELETE"], 1024 * 1024],
  [/^\/api\/import\/(thread|asset)$/, ["POST"], IMPORT_LIMIT],
  [/^\/api\//, ["GET", "POST", "DELETE"], 64 * 1024],
  [/^\/events$/, ["GET"], 0],
  [/^\/admin\/copy-old-hub$/, ["POST"], 0],
  [/^\/import$/, ["GET"], 0],
  [/^\/oauth\/app-client\.json$/, ["GET"], 0],
  // The viewer's pages, and its files (public code; the hashed ones may be cached).
  [/^\/(login|consent|thread\/[a-z0-9-]{1,48})?$/, ["GET"], 0],
  [/^\/(assets|icons)\//, ["GET"], 0],
  [/^\/fonts\/(serif|sans)\.woff2$/, ["GET"], 0],
  [/^\/(manifest\.webmanifest|sw\.js|offline\.html)$/, ["GET"], 0],
]

export default {
  async fetch(request, env): Promise<Response> {
    const path = new URL(request.url).pathname
    const cacheable =
      /^\/(\.well-known|assets|icons|fonts)\//.test(path) || path === "/api/auth/jwks"
    const response = await admit(request, env, path).catch((error) => {
      logError("request", error)
      return new Response("Internal error", { status: 500 })
    })
    return secured(response, cacheable)
  },
} satisfies ExportedHandler<Env>

// Refuses what cannot be served before any sign-in or database work.
async function admit(request: Request, env: Env, path: string): Promise<Response> {
  const known = ROUTES_SERVED.find(([pattern]) => pattern.test(path))
  if (!known) return new Response("Not found", { status: 404 })
  const [, methods, maxBody] = known
  if (!methods.includes(request.method)) return new Response("Not found", { status: 404 })
  if (path.startsWith("/api/auth/") && env.AUTH_LIMIT) {
    const key = request.headers.get("cf-connecting-ip") ?? "unknown"
    if (!(await env.AUTH_LIMIT.limit({ key })).success) {
      return new Response("Too many requests", { status: 429, headers: { "retry-after": "60" } })
    }
  }
  const capped = await capBody(request, maxBody)
  return capped ? route(capped, env) : new Response("Too large", { status: 413 })
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const auth = await authFor(env)

  if (path.startsWith("/api/auth/") || path.startsWith("/.well-known/")) {
    return serveAuth(auth, request, sendGuard(env))
  }
  // A request the Worker has checked, handed to the account's Durable Object.
  const toHub = (checked: Request, account: string, principal = "owner") => {
    const forwarded = new Request(checked)
    forwarded.headers.set(PRINCIPAL_HEADER, principal)
    return hubOf(env, account).fetch(forwarded)
  }
  if (path === "/mcp") {
    // A browser page on another origin cannot drive MCP.
    const origin = request.headers.get("origin")
    if (origin && origin !== env.PUBLIC_ORIGIN) return new Response("Forbidden", { status: 403 })
    return withAgent(auth, env, async (authorized, account, endsAt) => {
      const forwarded = new Request(authorized)
      forwarded.headers.delete("authorization")
      return endStreamAt(await toHub(forwarded, account, account), endsAt)
    })(request)
  }
  if (path === COPY_PATH) return copyOldHub(env, request)
  if (path === APP_CLIENT_PATH) return Response.json(appClientDocument(env.PUBLIC_ORIGIN))
  // The app sends a token instead of a cookie. No cookie is a fallback for a bad one.
  const viewerApi = path === "/events" || path.startsWith("/api/")
  if (viewerApi && request.headers.has("authorization")) {
    return withApp(auth, env, async (authorized, account, endsAt) => {
      const forwarded = new Request(authorized)
      forwarded.headers.delete("authorization")
      forwarded.headers.delete("cookie")
      return endStreamAt(await toHub(forwarded, account), endsAt)
    })(request)
  }
  if (path === "/events") {
    const account = await sessionAccount(auth, env, request)
    if (!account) return new Response("Sign in", { status: 401 })
    const forwarded = new Request(request)
    forwarded.headers.delete("cookie")
    return toHub(forwarded, account)
  }
  if (path.startsWith("/api/")) {
    const account = (incoming: Request) => sessionAccount(auth, env, incoming)
    const hub = (checked: Request, id: string) => toHub(checked, id)
    const limit = path.startsWith(IMPORT_PREFIX) ? IMPORT_LIMIT : undefined
    return createApi({ hub, account, origin: env.PUBLIC_ORIGIN, limit }).fetch(request)
  }
  if (path.startsWith("/fonts/")) return font(path)
  if (path === "/login") {
    const siteKey = env.TURNSTILE_SITE_KEY
    const human = { siteKey, action: TURNSTILE_ACTION, header: TURNSTILE_HEADER }
    return loginPage(human, url.searchParams, appClientId(env.PUBLIC_ORIGIN))
  }
  if (path === "/import") {
    if (await sessionAccount(auth, env, request)) return importPage()
    return Response.redirect(`${env.PUBLIC_ORIGIN}/login`, 302)
  }
  if (path === "/consent") {
    return consentPage(url.searchParams, appClientId(env.PUBLIC_ORIGIN))
  }
  if (isFile(path)) return env.ASSETS.fetch(request)
  if (isPage(path)) {
    if (await sessionAccount(auth, env, request)) return viewerPage(env.ASSETS, env.PUBLIC_ORIGIN)
    return Response.redirect(`${env.PUBLIC_ORIGIN}/login`, 302)
  }
  return new Response("Not found", { status: 404 })
}
