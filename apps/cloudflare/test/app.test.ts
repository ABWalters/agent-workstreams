import { env } from "cloudflare:workers"
import { expect, test } from "vitest"
import { APP_REDIRECT, appClientId, appResource } from "../src/auth/app-client.ts"
import { agentToken, appToken, browser, ORIGIN, post } from "./support.ts"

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
