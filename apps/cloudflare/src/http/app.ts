// The hosted HTTP guard: only a signed-in user reaches the viewer's routes, their own hub's, and
// a write must come from our own pages.
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"

export type ApiDeps = {
  // Serves a request that passed the guard, from that account's hub.
  hub: (request: Request, account: string) => Promise<Response>
  // The account of a browser request's session, or null.
  account: (request: Request) => Promise<string | null>
  origin: string
  // The largest body, where it is not the usual 64 KB.
  limit?: number
}

export function createApi({ hub, account, origin, limit = 64 * 1024 }: ApiDeps) {
  const app = new Hono<{ Variables: { account: string } }>()

  app.use("*", bodyLimit({ maxSize: limit }))
  app.use("*", async (c, next) => {
    const who = await account(c.req.raw)
    if (!who) return c.json({ error: "sign in first" }, 401)
    // The session is a cookie, so a write must come from our own pages.
    if (c.req.method !== "GET") {
      if (c.req.header("origin") !== origin) return c.json({ error: "wrong origin" }, 403)
      if (!c.req.header("content-type")?.startsWith("application/json")) {
        return c.json({ error: "send JSON" }, 415)
      }
    }
    c.set("account", who)
    await next()
  })

  app.all("*", (c) => {
    // No cookie travels on: the hub trusts the guard, not the caller.
    const forwarded = new Request(c.req.raw)
    forwarded.headers.delete("cookie")
    return hub(forwarded, c.get("account"))
  })
  return app
}
