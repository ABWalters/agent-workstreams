// The hosted HTTP adapter: the JSON API from @status-hub/contract on Hono. Each route checks the
// caller, parses the body and makes one HubPort call.
import {
  type CreateWorkstreamBody,
  type HubApi,
  type HubCall,
  type ReplyBatchBody,
  ROUTES,
} from "@status-hub/contract"
import type { HubPort, Result } from "@status-hub/rules"
import { type Context, Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"

export type ApiDeps = {
  hub: HubPort
  // The signed-in owner of a browser request, or null.
  owner: (request: Request) => Promise<string | null>
  origin: string
}

const createBody = z.strictObject({
  id: z.string().max(48),
  title: z.string().max(120),
}) satisfies z.ZodType<CreateWorkstreamBody>

const replyBody = z.strictObject({
  id: z.string().optional(),
  items: z.array(z.strictObject({ kind: z.literal("reply"), text: z.string().max(8000) })).max(20),
}) satisfies z.ZodType<ReplyBatchBody>

// The return type of a route comes from the contract, so the two cannot drift.
function send<K extends HubCall>(c: Context, result: Result<HubApi[K]["response"]>, ok: 200 | 201) {
  return result.ok ? c.json(result.value, ok) : c.json({ error: result.error }, result.status)
}

async function parse<T>(c: Context, schema: z.ZodType<T>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null))
  return parsed.success ? parsed.data : null
}

export function createApi({ hub, owner, origin }: ApiDeps) {
  const app = new Hono()

  app.use("/api/*", bodyLimit({ maxSize: 64 * 1024 }))
  app.use("/api/*", async (c, next) => {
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

  app.get(ROUTES.home, async (c) => {
    const result = await hub.home()
    return result.ok ? c.json(result.value, 200) : c.json({ error: result.error }, result.status)
  })

  app.get(ROUTES.workstreams, async (c) => send<"GET /api/workstreams">(c, await hub.list(), 200))

  app.get(ROUTES.workstream, async (c) => {
    const result = await hub.view(c.req.param("id"))
    return result.ok ? c.json(result.value, 200) : c.json({ error: result.error }, result.status)
  })

  app.post(ROUTES.workstreams, async (c) => {
    const body = await parse(c, createBody)
    if (!body) return c.json({ error: "send id and title" }, 400)
    return send<"POST /api/workstreams">(c, await hub.create(body, null), 201)
  })

  app.post(ROUTES.batches, async (c) => {
    const body = await parse(c, replyBody)
    // The viewer shows the reason beside each item it could not send.
    if (!body) {
      const error = "This hub takes a written reply only, for now"
      return c.json({ error, items: [{ index: 0, error }] }, 400)
    }
    const result = await hub.reply(c.req.param("workstream"), body)
    return send<"POST /api/w/:workstream/batches">(c, result, 201)
  })

  return app
}
