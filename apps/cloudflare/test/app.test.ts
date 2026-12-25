import { env } from "cloudflare:workers"
import { expect, test } from "vitest"
import { APP_REDIRECT, appClientId, appResource } from "../src/auth/app-client.ts"
import { isAppRequest } from "../src/auth/app-consent.ts"
import { agentToken, appToken, browser, ORIGIN, post, signIn } from "./support.ts"

const bearer = (token: string, path: string, init: RequestInit = {}) =>
  browser()(path, {
    ...(init as object),
    headers: { authorization: `Bearer ${token}`, origin: "", "content-type": "application/json" },
  })

test("the hub serves the app's client document", async () => {
  const doc = await (await browser()("/oauth/app-client.json")).json()
  expect(doc).toMatchObject({ client_id: appClientId(ORIGIN), redirect_uris: [APP_REDIRECT] })
})

test("the app's token reads, writes and listens without a cookie or an origin", async () => {
  const { token, grant, refresh } = await appToken()
  expect(grant.scope?.split(" ").sort()).toEqual(["app", "offline_access"])
  expect((await bearer(token, "/api/home")).status).toBe(200)
  const made = await bearer(token, "/api/threads", post({ id: "from-app", title: "From the app" }))
  expect(made.status).toBe(201)
  const events = await bearer(token, "/events")
  expect(events.headers.get("content-type")).toBe("text/event-stream")
  await events.body?.cancel()
  const next = await refresh()
  expect(next.status).toBe(200)
  const fresh = (await next.json()) as { access_token: string }
  expect((await bearer(fresh.access_token, "/api/home")).status).toBe(200)
})

test("the app's token is no agent's, and an agent's is not the app's", async () => {
  const app = await appToken()
  expect((await bearer(app.token, "/mcp", post({}))).ok).toBe(false)
  const agent = await agentToken()
  expect((await bearer(agent.token, "/api/home")).status).toBe(401)
  expect((await bearer(agent.token, "/events")).status).toBe(401)
  expect((await bearer("nonsense", "/api/home")).status).toBe(401)
})

test("a bad token does not fall back to a browser's session", async () => {
  const { owner } = await agentToken()
  const headers = { authorization: "Bearer nonsense" }
  expect((await owner("/api/home", { headers })).status).toBe(401)
})

test("only the app's client may ask for its scope or audience", async () => {
  await appToken()
  const agent = await agentToken()
  const ask = (client: string, scope: string, resource: string) =>
    agent.owner(
      `/api/auth/oauth2/authorize?${new URLSearchParams({
        response_type: "code",
        client_id: client,
        redirect_uri: "http://127.0.0.1:33418/callback",
        scope,
        resource,
        state: "s",
        code_challenge: "a".repeat(43),
        code_challenge_method: "S256",
      })}`,
    )
  const claude = "https://claude.ai/oauth/claude-code-client-metadata"
  expect((await ask(claude, "app", appResource(ORIGIN))).status).toBe(400)
  expect((await ask(claude, "hub", appResource(ORIGIN))).status).toBe(400)
  expect((await ask(claude, "hub app", `${ORIGIN}/mcp`)).status).toBe(400)
  const app = appClientId(ORIGIN)
  expect((await ask(app, "hub", `${ORIGIN}/mcp`)).status).toBe(400)
  expect((await ask(app, "app hub", appResource(ORIGIN))).status).toBe(400)
})

const query = (over: Record<string, string> = {}) =>
  new URLSearchParams({
    response_type: "code",
    client_id: appClientId(ORIGIN),
    redirect_uri: APP_REDIRECT,
    scope: "app offline_access",
    resource: appResource(ORIGIN),
    state: "s",
    code_challenge: "a".repeat(43),
    code_challenge_method: "S256",
    ...over,
  })

test("the app is not asked right after its sign-in; an agent is", async () => {
  expect((await appToken()).asked).toBe(false)
  expect((await appToken()).asked).toBe(false)
  // Agents keep what was approved before, so start from none.
  await env.DB.prepare("DELETE FROM oauthConsent").run()
  expect((await agentToken()).asked).toBe(true)
})

test("a browser already signed in is asked, whatever was approved before", async () => {
  const { owner } = await appToken()
  for (let i = 0; i < 2; i++) {
    const res = await owner(`/api/auth/oauth2/authorize?${query()}`)
    const to = new URL(res.headers.get("location") ?? "", ORIGIN)
    expect([res.status, to.pathname]).toEqual([302, "/consent"])
    const page = await (await owner(to.pathname + to.search)).text()
    expect(page).toContain("Let the Threadwrangler app in?")
  }
})

test("only the app's own request counts for skipping consent", () => {
  expect(isAppRequest(ORIGIN, query())).toBe(true)
  const others: Record<string, string>[] = [
    { client_id: "https://claude.ai/oauth/claude-code-client-metadata" },
    { client_id: `${appClientId(ORIGIN)}?x` },
    { redirect_uri: "http://127.0.0.1:1/callback" },
    { redirect_uri: "threadwrangler://oauth/callback2" },
    { scope: "app hub offline_access" },
    { resource: `${ORIGIN}/mcp` },
    { code_challenge_method: "plain" },
    { prompt: "consent" },
  ]
  for (const over of others) expect(isAppRequest(ORIGIN, query(over))).toBe(false)
  const twice = query()
  twice.append("client_id", "another")
  expect(isAppRequest(ORIGIN, twice)).toBe(false)
})

test("a sign-in request cannot be rewritten into the app's", async () => {
  await agentToken()
  const asked = await browser()(`/api/auth/oauth2/authorize?${query()}`)
  const signed = new URL(asked.headers.get("location") ?? "", ORIGIN).searchParams
  signed.set("redirect_uri", "http://127.0.0.1:33418/callback")
  const { response } = await signIn({ oauth_query: signed.toString() })
  expect(response.status).toBe(400)
})

test("the sign-in pages load their own fonts and name who asks", async () => {
  const font = await browser()("/fonts/serif.woff2")
  expect(font.headers.get("content-type")).toBe("font/woff2")
  const login = await (await browser()(`/login?${query()}`)).text()
  expect(login).toContain("To the app on your phone.")
  const claude = query({ client_id: "https://claude.ai/oauth/claude-code-client-metadata" })
  const consent = await (await browser()(`/consent?${claude}`)).text()
  expect(consent).toContain("Let Claude Code in?")
  expect(consent).toContain("Identified by <b>claude.ai</b>")
})

test("signing out ends the app's refresh token", async () => {
  const { grant, refresh } = await appToken()
  const revoked = await browser()("/api/auth/oauth2/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: "" },
    body: new URLSearchParams({
      client_id: appClientId(ORIGIN),
      token: grant.refresh_token ?? "",
      token_type_hint: "refresh_token",
    }).toString(),
  })
  expect(revoked.status).toBe(200)
  expect((await refresh()).ok).toBe(false)
})

test("a changed owner address stops the app's token", async () => {
  const { token } = await appToken()
  const was = env.OWNER_EMAIL
  env.OWNER_EMAIL = "new-owner@example.com"
  try {
    expect((await bearer(token, "/api/home")).status).toBe(403)
  } finally {
    env.OWNER_EMAIL = was
  }
})
