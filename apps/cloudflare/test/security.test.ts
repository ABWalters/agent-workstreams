import { runInDurableObject } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { beforeEach, expect, test, vi } from "vitest"
import revokeAll from "../scripts/revoke-all.sql?raw"
import { outbox } from "../src/auth/dev-sender.ts"
import { endStreamAt } from "../src/http/limits.ts"
import { sendBudget } from "../src/storage/send-budget.ts"
import worker from "../src/worker/index.ts"
import { agentToken, askCode, browser, freshBudget, lastCode, ORIGIN, post } from "./support.ts"

beforeEach(async () => {
  outbox.length = 0
  await freshBudget().catch(() => {})
})

const signInWith = (otp: string) =>
  browser()("/api/auth/sign-in/email-otp", post({ email: env.OWNER_EMAIL, otp }))

const listTools = (token: string, as = env) =>
  worker.fetch(
    new Request(`${ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }) as never,
    as,
  )

test("a failed human check sends nothing, whatever is wrong with it", async () => {
  for (const token of ["", "bot", "elsewhere", "other-form"]) {
    expect((await askCode(browser(), env.OWNER_EMAIL, token)).status).toBe(400)
  }
  expect(outbox).toEqual([])
})

test("a second request within a minute keeps the first code and answers alike", async () => {
  await askCode(browser(), env.OWNER_EMAIL)
  const first = await lastCode()
  const again = await Promise.all([1, 2, 3].map(() => askCode(browser(), env.OWNER_EMAIL)))
  expect(await Promise.all(again.map((r) => r.json()))).toEqual(Array(3).fill({ success: true }))
  expect(outbox).toHaveLength(1)
  expect((await signInWith(first)).status).toBe(200)
  // Single use.
  expect((await signInWith(first)).status).toBe(400)
})

test("the address limit treats the owner in cooldown like a stranger", async () => {
  const statuses = async (email: string) => {
    const go = browser()
    const seen: number[] = []
    for (let i = 0; i < 4; i++) seen.push((await askCode(go, email)).status)
    return seen
  }
  expect(await statuses(env.OWNER_EMAIL)).toEqual(await statuses("stranger@example.com"))
})

test("the owner is mailed at most 5 times an hour and 20 a day", async () => {
  const stub = env.HUB.get(env.HUB.idFromName("hub"))
  await runInDurableObject(stub, (_, state) => {
    const take = sendBudget(state.storage.sql)
    const minute = 61_000
    const hour = [0, 1, 2, 3, 4, 5].map((i) => take(i * minute))
    expect(hour).toEqual([true, true, true, true, true, false])
    let sent = 5
    for (let h = 1; h < 23; h++) {
      for (let i = 0; i < 5; i++) if (take(h * 3_700_000 + i * minute)) sent++
    }
    expect(sent).toBe(20)
    expect(take(25 * 3_700_000)).toBe(true)
  })
})

test("three wrong tries spend the code, and a code expires", async () => {
  await askCode(browser(), env.OWNER_EMAIL)
  const code = await lastCode()
  for (let i = 0; i < 3; i++) await signInWith("wrong!")
  expect((await signInWith(code)).status).toBe(400)

  outbox.length = 0
  await freshBudget()
  await askCode(browser(), env.OWNER_EMAIL)
  const late = await lastCode()
  await env.DB.prepare("UPDATE verification SET expiresAt = ?").bind("2000-01-01").run()
  expect((await signInWith(late)).status).toBe(400)
})

test("tokens are short, refresh rotates and ends 90 days after the sign-in", async () => {
  const { grant, refresh } = await agentToken()
  expect(grant.expires_in).toBe(900)
  const next = await refresh()
  expect(next.status).toBe(200)
  const rotated = (await next.json()) as { refresh_token: string }
  expect(rotated.refresh_token).not.toBe(grant.refresh_token)
  await env.DB.prepare("UPDATE oauthRefreshToken SET authTime = ?").bind("2000-01-01").run()
  expect((await refresh(rotated.refresh_token)).status).toBe(400)
})

test("a changed owner address stops refresh, access and new grants", async () => {
  const { token, refresh, owner } = await agentToken()
  const was = env.OWNER_EMAIL
  env.OWNER_EMAIL = "new-owner@example.com"
  try {
    expect((await refresh()).ok).toBe(false)
    expect((await listTools(token, env)).status).toBe(403)
    expect((await owner(`/api/auth/oauth2/authorize?client_id=x`)).status).toBe(403)
    const consent = await owner("/api/auth/oauth2/consent", post({ accept: true }))
    expect(consent.status).toBe(403)
  } finally {
    env.OWNER_EMAIL = was
  }
})

test("revoke-all ends sessions, access tokens and refresh tokens", async () => {
  const { token, refresh, owner } = await agentToken()
  expect((await listTools(token)).status).toBe(200)
  for (const statement of revokeAll.replace(/^--.*$/gm, "").split(";")) {
    if (statement.trim()) await env.DB.prepare(statement).run()
  }
  expect((await listTools(token)).status).toBe(403)
  expect((await refresh()).ok).toBe(false)
  expect((await owner("/api/workstreams")).status).toBe(401)
})

test("unknown, unsupported and oversized requests are refused", async () => {
  const prepare = vi.spyOn(env.DB, "prepare")
  expect((await browser()("/wp-login.php")).status).toBe(404)
  expect((await browser()("/login", { method: "PUT" })).status).toBe(404)
  const large = post({ email: "a".repeat(20_000) })
  expect((await browser()("/api/auth/sign-in/email-otp", large)).status).toBe(413)
  expect(prepare).not.toHaveBeenCalled()
  prepare.mockRestore()
})

test("pages carry the security headers, and only the sign-in page may load Turnstile", async () => {
  const login = await browser()("/login")
  expect(login.headers.get("x-content-type-options")).toBe("nosniff")
  expect(login.headers.get("permissions-policy")).toContain("camera=()")
  expect(login.headers.get("cache-control")).toBe("no-store")
  expect(login.headers.get("content-security-policy")).toContain(
    "frame-src https://challenges.cloudflare.com",
  )
  const consent = await browser()("/consent")
  expect(consent.headers.get("content-security-policy")).not.toContain("challenges")
})

test("an event stream ends when its token does", async () => {
  const open = new Response(new ReadableStream({ start() {} }), {
    headers: { "content-type": "text/event-stream" },
  })
  expect(await endStreamAt(open, Date.now() + 50).text()).toBe("")
})

test("anonymous requests get no page and no data from the viewer's routes", async () => {
  for (const path of ["/", "/w/anything"]) {
    const page = await browser()(path)
    expect([page.status, page.headers.get("location")]).toEqual([302, `${ORIGIN}/login`])
    expect(page.headers.get("x-content-type-options")).toBe("nosniff")
  }
  for (const path of ["/api/home", "/api/workstreams", "/api/workstreams/anything"]) {
    const data = await browser()(path)
    expect(data.status).toBe(401)
    expect(data.headers.get("cache-control")).toBe("no-store")
  }
  const writes = [
    "/api/w/anything/batches",
    "/api/w/anything/nudges",
    "/api/w/anything/assets",
    "/api/batches/anything/retry",
    "/api/workstreams/anything/reads",
    "/api/workstreams/anything/shelf",
  ]
  for (const path of writes) expect((await browser()(path, post({}))).status).toBe(401)
  const gone = { method: "DELETE", headers: { "content-type": "application/json" } }
  expect((await browser()("/api/batches/anything", gone)).status).toBe(401)
  expect((await browser()("/api/workstreams/anything/assets/0123456789ab.png")).status).toBe(401)
  expect((await browser()("/events")).status).toBe(401)
})
