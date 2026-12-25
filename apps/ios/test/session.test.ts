import { expect, test } from "bun:test"
import { hubName, hubNote, lastDay, listed, parseHubs, remember } from "../src/logic/hubs.ts"
import { authorizeUrl, codeFrom, isHostedDocument, type Tokens } from "../src/logic/oauth.ts"
import { createSession, type Post } from "../src/logic/session.ts"

const HUB = "https://hub.example.com"
const NOW = 1_000_000

const grant = (n: number) => ({ access_token: `a${n}`, refresh_token: `r${n}`, expires_in: 900 })

function setup(stored: Tokens | null, post?: Post) {
  let saved = stored
  let renewals = 0
  const answer: Post = async () => ({ ok: true, status: 200, json: async () => grant(++renewals) })
  const session = createSession(
    HUB,
    {
      load: async () => saved,
      save: async (t) => {
        saved = t
      },
      clear: async () => {
        saved = null
      },
    },
    post ?? answer,
    () => NOW,
  )
  return { session, saved: () => saved, renewals: () => renewals }
}

const fresh = { access: "a0", refresh: "r0", expiresAt: NOW + 900_000 }
const stale = { ...fresh, expiresAt: NOW }
const refused =
  (status: number): Post =>
  async () => ({ ok: false, status, json: async () => ({}) })

test("the token goes to its own hub and nowhere else", async () => {
  const { session } = setup(fresh)
  expect(await session.headers(`${HUB}/api/home`)).toEqual({ authorization: "Bearer a0" })
  for (const url of [
    "https://elsewhere.example.com/api/home",
    "https://hub.example.com.evil.example/x",
    "http://hub.example.com/api/home",
    "/api/home",
  ]) {
    expect(await session.headers(url)).toEqual({})
  }
})

test("requests at once renew a lapsing token once", async () => {
  const { session, saved, renewals } = setup(stale)
  const seen = await Promise.all([1, 2, 3].map(() => session.headers(`${HUB}/a`)))
  expect(seen.map((h) => h.authorization)).toEqual(Array(3).fill("Bearer a1"))
  expect(renewals()).toBe(1)
  expect(saved()?.refresh).toBe("r1")
})

test("a refused token is renewed and the request sent once more", async () => {
  const { session } = setup(fresh)
  const sent: string[] = []
  const fetch = session.wrap(async (_url, init?: { headers?: Record<string, string> }) => {
    sent.push(init?.headers?.authorization ?? "")
    return { status: sent.length === 1 ? 401 : 200 }
  })
  expect((await fetch(`${HUB}/api/home`)).status).toBe(200)
  expect(sent).toEqual(["Bearer a0", "Bearer a1"])
})

test("a refused renewal signs out; a hub that is down does not", async () => {
  const gone = setup(stale, refused(400))
  let ended = 0
  gone.session.onEnded(() => ended++)
  expect(await gone.session.headers(`${HUB}/a`)).toEqual({})
  expect([ended, gone.saved()]).toEqual([1, null])

  for (const post of [refused(503), refused(429), () => Promise.reject(new Error("offline"))]) {
    const down = setup(stale, post)
    await down.session.headers(`${HUB}/a`)
    expect(down.saved()).toEqual(stale)
  }
})

test("signing out during a renewal stays signed out", async () => {
  let answer = () => {}
  const { session, saved } = setup(stale, async (url) => {
    if (url.endsWith("/token")) await new Promise<void>((done) => (answer = done))
    return { ok: true, status: 200, json: async () => grant(1) }
  })
  const request = session.headers(`${HUB}/a`)
  await Bun.sleep(0)
  await session.signOut()
  answer()
  expect(await request).toEqual({})
  expect(saved()).toBeNull()
})

test("the request asks for the app's scope and audience, and takes only its own answer", () => {
  const url = new URL(authorizeUrl(HUB, "challenge", "s1"))
  expect(url.searchParams.get("scope")).toBe("app offline_access")
  expect(url.searchParams.get("resource")).toBe(`${HUB}/api`)
  expect(url.searchParams.get("code_challenge_method")).toBe("S256")
  const back = "threadwrangler://oauth/callback?code=c&state="
  expect(codeFrom(`${back}s1`, HUB, "s1")).toBe("c")
  expect(() => codeFrom(`${back}other`, HUB, "s1")).toThrow()
  expect(() => codeFrom(`${back}s1&iss=https://evil.example/api/auth`, HUB, "s1")).toThrow()
  expect(() => codeFrom("threadwrangler://oauth/callback?state=s1", HUB, "s1")).toThrow()
})

test("hubs are remembered latest first, and only a hub's own document marks it hosted", () => {
  const a = { origin: "https://a.example.com", hosted: false }
  const b = { origin: "https://b.example.com", hosted: true }
  expect(remember(remember([a], b), a)).toEqual([a, b])
  expect(parseHubs(JSON.stringify([a, { origin: 1 }]))).toEqual([a])
  expect(parseHubs("nonsense")).toEqual([])
  expect(isHostedDocument(HUB, { client_id: `${HUB}/oauth/app-client.json` })).toBe(true)
  expect(isHostedDocument(HUB, {})).toBe(false)
})

test("the official hub goes by name and comes first; a sign-in keeps its first day", async () => {
  const own = { origin: "https://own.example.com", hosted: false }
  expect(hubName(HUB, HUB)).toBe("Official server")
  expect(hubName(own.origin, HUB)).toBe("own.example.com")
  expect(listed([own, { origin: HUB, hosted: true }], HUB).map((h) => h.origin)).toEqual([
    HUB,
    own.origin,
  ])
  expect(listed([own], null)).toEqual([own])
  expect(hubNote(own, HUB, false)).toBe("Your own, no sign-in")
  expect(hubNote({ origin: HUB, hosted: true }, HUB, true)).toBe("Signed in")
  expect(lastDay(Date.UTC(2026, 11, 25, 12))).toBe("25 March")

  const { session, saved } = setup(null)
  await session.signIn(stale)
  await session.headers(`${HUB}/a`)
  expect(saved()).toMatchObject({ refresh: "r1", since: NOW })
})
