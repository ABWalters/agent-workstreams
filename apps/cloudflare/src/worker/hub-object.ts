// The one Durable Object: it holds the hub's SQLite and serves MCP, so the event layer and the
// data live together. Only the Worker can reach it. An alarm routes each batch after its hold.
import { DurableObject } from "cloudflare:workers"
import type { CreateWorkstreamBody, ReplyBatchBody } from "@status-hub/contract"
import { createAnswersService, HubError, type Result } from "@status-hub/rules"
import { createHubMcp } from "../mcp/server.ts"
import { sqliteStore } from "../storage/sqlite-store.ts"
import type { Env } from "./env.ts"

export const PRINCIPAL_HEADER = "x-hub-principal"

export class HubObject extends DurableObject<Env> {
  private readonly hub = createAnswersService(sqliteStore(this.ctx.storage.sql), {
    holdMs: this.env.HOLD_MS ? Number(this.env.HOLD_MS) : undefined,
  })
  private readonly mcp = createHubMcp(this.hub, {
    pageUrl: (id) => `${this.env.PUBLIC_ORIGIN}/w/${id}`,
    wrote: () => this.arm(),
  })

  override async fetch(request: Request): Promise<Response> {
    const principal = request.headers.get(PRINCIPAL_HEADER)
    if (!principal) return new Response("Forbidden", { status: 403 })
    return this.mcp(request, principal)
  }

  list() {
    return this.run(() => this.hub.list())
  }

  create(body: CreateWorkstreamBody, owner: string | null) {
    return this.run(() => this.hub.create(body, owner))
  }

  reply(workstream: string, body: ReplyBatchBody) {
    return this.run(() => this.hub.reply(workstream, body))
  }

  override async alarm(): Promise<void> {
    this.hub.routeDue()
    await this.arm()
  }

  private async arm(): Promise<void> {
    const due = this.hub.nextDue()
    if (due !== undefined) await this.ctx.storage.setAlarm(due)
  }

  private async run<T>(work: () => T): Promise<Result<T>> {
    try {
      const value = work()
      await this.arm()
      return { ok: true, value }
    } catch (error) {
      if (!(error instanceof HubError)) throw error
      return { ok: false, status: error.status, error: error.message }
    }
  }
}
