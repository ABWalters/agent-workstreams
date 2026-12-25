// Drives the Worker the way a browser and an MCP client do.
import { runInDurableObject } from "cloudflare:test"
import { env, exports } from "cloudflare:workers"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { EventsClientExtension } from "@modelcontextprotocol/client/ext/events"
import { vi } from "vitest"
import { accountOf } from "../src/auth/account.ts"
import { APP_REDIRECT, appClientId, appResource } from "../src/auth/app-client.ts"
import { outbox } from "../src/auth/dev-sender.ts"

export const ORIGIN = "https://hub.example.com"
export const CLIENT_ID = "https://claude.ai/oauth/claude-code-client-metadata"
const REDIRECT = "http://127.0.0.1:33418/callback"

export type Init = { method?: string; headers?: Record<string, string>; body?: string }

let caller = 0
// Each browser gets its own address, so one test's sign-ins do not rate limit another's.
export function browser() {
  const ip = `203.0.113.${++caller}`
  const jar = new Map<string, string>()
  return async (path: string, init: Init = {}) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ")
    const response = await exports.default.fetch(
      new Request(new URL(path, ORIGIN), {
        ...init,
        redirect: "manual",
        headers: { "cf-connecting-ip": ip, origin: ORIGIN, cookie, ...init.headers },
      }),
    )
    for (const line of response.headers.getSetCookie()) {
      const [name, ...value] = (line.split(";")[0] ?? "").split("=")
      jar.set(name as string, value.join("="))
    }
    return response
  }
}

export const post = (body: unknown): Init => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
})

export const askCode = (go: ReturnType<typeof browser>, email: string, human = "human") => {
  const init = post({ email, type: "sign-in" })
  init.headers = { ...init.headers, "x-turnstile-token": human }
  return go("/api/auth/email-otp/send-verification-otp", init)
}

// The Durable Object of an address's account.
export const hubFor = async (email: string = env.OWNER_EMAIL) =>
  env.HUB.get(env.HUB.idFromName(await accountOf(env.DB, email)))

// As if the earlier mails to the owner were long ago.
export const freshBudget = () =>
  runInDurableObject(env.HUB.get(env.HUB.idFromName("sends")), (_, state) => {
    state.storage.sql.exec("DELETE FROM code_sends")
  })

export async function lastCode(): Promise<string> {
  const mail = await vi.waitFor(() => {
    const last = outbox.at(-1)
    if (!last) throw new Error("no mail yet")
    return last
  })
  return /\b\d{6}\b/.exec(mail.text)?.[0] ?? ""
}

export async function signIn(extra: Record<string, string> = {}) {
  const go = browser()
  outbox.length = 0
  await freshBudget()
  await askCode(go, env.OWNER_EMAIL)
  const otp = await lastCode()
  const response = await go(
    "/api/auth/sign-in/email-otp",
    post({ email: env.OWNER_EMAIL, otp, ...extra }),
  )
  return { go, response }
}

// The fetch from before any spy: spying twice would otherwise call itself.
const real = globalThis.fetch

// Claude Code's metadata document, so no test reaches the network.
export function serveClientDocument() {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url !== CLIENT_ID) return real(input, init)
    return Response.json({
      client_id: CLIENT_ID,
      client_name: "Claude Code",
      redirect_uris: ["http://127.0.0.1/callback"],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    })
  })
}

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")

type OAuthClient = {
  id: string
  redirect: string
  scope: string
  resource: string
  // Calls the token endpoint as a native app does: no cookie and no origin.
  native?: boolean
}

const bare = (path: string, init: Init) => exports.default.fetch(new Request(ORIGIN + path, init))

// The whole OAuth flow of an MCP client.
export async function agentToken() {
  serveClientDocument()
  return oauthFlow({
    id: CLIENT_ID,
    redirect: REDIRECT,
    scope: "hub offline_access",
    resource: `${ORIGIN}/mcp`,
  })
}

// The same flow as the iOS app runs it.
export const appToken = () =>
  oauthFlow({
    id: appClientId(ORIGIN),
    redirect: APP_REDIRECT,
    scope: "app offline_access",
    resource: appResource(ORIGIN),
    native: true,
  })

// Authorize, sign in by code, consent, exchange.
async function oauthFlow(client: OAuthClient) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  const query = new URLSearchParams({
    response_type: "code",
    client_id: client.id,
    redirect_uri: client.redirect,
    scope: client.scope,
    resource: client.resource,
    state: "s",
    code_challenge: base64url(digest),
    code_challenge_method: "S256",
  })
  const start = await browser()(`/api/auth/oauth2/authorize?${query}`)
  const login = new URL(start.headers.get("location") ?? "", ORIGIN)
  const { go, response } = await signIn({ oauth_query: login.search.slice(1) })
  // A client approved before goes straight back with its code; the app is asked every time.
  let next = new URL(((await response.json()) as { url: string }).url, ORIGIN)
  const asked = !next.searchParams.has("code")
  if (asked) {
    const accepted = await go(
      "/api/auth/oauth2/consent",
      post({ accept: true, oauth_query: next.search.slice(1) }),
    )
    const granted = (await accepted.json()) as { url?: string; redirect_uri?: string }
    next = new URL(granted.url ?? granted.redirect_uri ?? "")
  }
  const code = next.searchParams.get("code") ?? ""
  const exchange = client.native ? bare : go
  const token = await exchange("/api/auth/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.id,
      redirect_uri: client.redirect,
      code,
      code_verifier: verifier,
      resource: client.resource,
    }).toString(),
  })
  const body = (await token.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    scope?: string
  }
  if (!body.access_token) throw new Error(`no token: ${JSON.stringify(body)}`)
  const refresh = (refreshToken = body.refresh_token ?? "") =>
    exchange("/api/auth/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: client.id,
        refresh_token: refreshToken,
        resource: client.resource,
      }).toString(),
    })
  return { token: body.access_token, owner: go, grant: body, refresh, asked }
}

export async function mcpClient(token: string, seen: (request: Request) => void = () => {}) {
  const events = new EventsClientExtension({ pollIntervalFloorMs: 50 })
  const client = new Client(
    { name: "test-agent", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" }, extensions: [events] },
  )
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
      fetch: (url, init) => {
        const request = new Request(url, init as RequestInit)
        seen(request)
        return exports.default.fetch(request)
      },
    }),
  )
  return { client, events }
}
