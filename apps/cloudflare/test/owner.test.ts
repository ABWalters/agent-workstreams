import { env } from "cloudflare:workers"
import { expect, test } from "vitest"
import { outbox } from "../src/auth/dev-sender.ts"
import worker from "../src/worker/index.ts"
import { askCode, browser, ORIGIN, post, signIn } from "./support.ts"

test("another address gets the same answer, no mail and no account", async () => {
  outbox.length = 0
  const other = await askCode(browser(), "stranger@example.com")
  const owner = await askCode(browser(), env.OWNER_EMAIL)
  expect([other.status, await other.json()]).toEqual([owner.status, await owner.json()])
  expect(outbox.map((m) => m.to)).not.toContain("stranger@example.com")
  const users = await env.DB.prepare("SELECT email FROM user").all()
  expect(users.results).toEqual([{ email: env.OWNER_EMAIL }])
})

test("a wrong code is refused the same way for every address, however often", async () => {
  await askCode(browser(), env.OWNER_EMAIL)
  const answers: string[] = []
  for (const email of [env.OWNER_EMAIL, "stranger@example.com"]) {
    for (let i = 0; i < 5; i++) {
      const tried = await browser()("/api/auth/sign-in/email-otp", post({ email, otp: "000000x" }))
      answers.push(`${tried.status} ${await tried.text()}`)
    }
  }
  expect(new Set(answers).size).toBe(1)
})

test("the API needs the owner's session, from the hub's own origin", async () => {
  expect((await browser()("/api/workstreams")).status).toBe(401)
  const { go } = await signIn()
  expect((await go("/api/workstreams")).status).toBe(200)
  const foreign = post({ id: "x", title: "x" })
  foreign.headers = { ...foreign.headers, origin: "https://evil.example" }
  expect((await go("/api/workstreams", foreign)).status).toBe(403)
})

test("a session stops working when the allowed address changes", async () => {
  const { response } = await signIn()
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")
  const answer = await worker.fetch(
    new Request(`${ORIGIN}/api/workstreams`, { headers: { cookie } }) as never,
    { ...env, OWNER_EMAIL: "new-owner@example.com" },
  )
  expect(answer.status).toBe(401)
})

test("a made-up token is refused", async () => {
  const refused = await browser()("/mcp", {
    ...post({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    headers: { authorization: "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0." },
  })
  expect(refused.status).toBe(401)
})
