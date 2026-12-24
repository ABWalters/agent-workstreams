// The hosted HTTP guard: only the signed-in owner reaches the viewer's routes, and a write must
// come from our own pages. What passes goes to the hub.
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"

export type ApiDeps = {
  // Serves a request that passed the guard.
  hub: (request: Request) => Promise<Response>
  // The signed-in owner of a browser request, or null.
  owner: (request: Request) => Promise<string | null>
  origin: string
}

export function createApi({ hub, owner, origin }: ApiDeps) {
  const app = new Hono()

  app.use("*", bodyLimit({ maxSize: 64 * 1024 }))
  app.use("*", async (c, next) => {
    if (!(await owner(c.req.raw))) return c.json({ error: "sign in first" }, 401)
    // The session is a cookie, so a write must come from our own pages.
    if (c.req.method !== "GET") {
      if (c.req.header("origin") !== origin) return c.json({ error: "wrong origin" }, 403)
      if (!c.req.header("content-type")?.startsWith("application/json")) {
        return c.json({ error: "send JSON" }, 415)
      }
    }
    await next()
  })

  app.all("*", (c) => {
    // No cookie travels on: the hub trusts the guard, not the caller.
    const forwarded = new Request(c.req.raw)
    forwarded.headers.delete("cookie")
    return hub(forwarded)
  })
  return app
}
