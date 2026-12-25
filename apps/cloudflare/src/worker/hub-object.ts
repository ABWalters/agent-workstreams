// An account's Durable Object: it holds that hub's SQLite and runs the shared hub over it, so the
// rules, the data, MCP and the live stream live together. Only the Worker can reach it, and it has
// checked the caller and picked the account. An alarm ends holds and snoozes that a timer lost to eviction would have.
import { DurableObject } from "cloudflare:workers"
import { BatchError, type DeskPort, Hub, HubError } from "@threadwrangler/rules"
import { endStreamOn } from "../http/limits.ts"
import { createHubMcp } from "../mcp/server.ts"
import { copyHub, countRows, readRows } from "../storage/copy-hub.ts"
import { sendBudget } from "../storage/send-budget.ts"
import { sqliteListeners, sqliteStore } from "../storage/sqlite-store.ts"
import type { Env } from "./env.ts"
import { oldHub } from "./hubs.ts"
import { workerLog } from "./log.ts"
import { prompts, readCard } from "./mcp-files.ts"
import { serveApi } from "./serve-api.ts"
import { changeStream } from "./stream.ts"

export const PRINCIPAL_HEADER = "x-hub-principal"

// There is no OpenCode server to start a thread in, so the desk is empty.
const NO_DESK: DeskPort = {
  seen: () => {},
  check: (request) => {
    throw new HubError(`no request "${request}"`, 404)
  },
  start: () => {},
  views: async () => [],
  flushHeld: async () => {},
}

export class HubObject extends DurableObject<Env> {
  private readonly store = sqliteStore(this.ctx.storage.sql, (write) =>
    this.ctx.storage.transactionSync(write),
  )
  private readonly listeners = sqliteListeners(this.ctx.storage.sql)
  private readonly hub = new Hub(
    this.store,
    async () => ({ delivered: false, reason: "a hosted server cannot wake a session" }),
    () => NO_DESK,
    {
      holdMs: this.env.HOLD_MS ? Number(this.env.HOLD_MS) : undefined,
      wakeFallback: false,
      listening: this.listeners.book,
      log: workerLog,
    },
  )
  private readonly sends = sendBudget(this.ctx.storage.sql)
  private readonly mcp = createHubMcp(this.hub, {
    prompts,
    card: readCard,
    readAsset: (ref) => this.store.readAsset(ref),
    pageUrl: (id) => `${this.env.PUBLIC_ORIGIN}/thread/${id}`,
    heard: (thread, session) => this.listeners.heard(thread, session),
    failed: (cause) => this.probeStorage(cause),
  })
  // Aborted once this object has lost its storage: its streams end, and clients reconnect.
  private readonly lost = new AbortController()

  override async fetch(request: Request): Promise<Response> {
    const principal = request.headers.get(PRINCIPAL_HEADER)
    if (!principal) return new Response("Forbidden", { status: 403 })
    await this.expire()
    const path = new URL(request.url).pathname
    try {
      if (path === "/mcp") {
        return endStreamOn(await this.mcp(request, principal), this.lost.signal)
      }
      if (path === "/events") {
        const stream = changeStream(this.hub, () => this.probeStorage())
        return endStreamOn(stream, this.lost.signal)
      }
      const transaction = <T>(write: () => T) => this.ctx.storage.transactionSync(write)
      return await serveApi(this.hub, this.store, transaction, request)
    } catch (error) {
      if (error instanceof BatchError) {
        return Response.json({ error: error.message, items: error.items }, { status: 400 })
      }
      if (error instanceof HubError) {
        return Response.json({ error: error.message }, { status: error.status })
      }
      // Not thrown on: the runtime would log its message.
      this.hub.note({ event: "error", where: "hub_request" }, error)
      return Response.json({ error: "internal error" }, { status: 500 })
    } finally {
      await this.arm()
    }
  }

  // After a deploy, Cloudflare refuses storage to the instance it replaced but leaves its streams
  // open, where they would hear nothing more. Any error asks here; only refused storage counts.
  private probeStorage(cause?: unknown): void {
    if (this.lost.signal.aborted) return
    try {
      this.ctx.storage.sql.exec("SELECT 1 FROM threads LIMIT 1").toArray()
    } catch (error) {
      this.hub.note({ event: "streams_closed", where: "storage_lost" }, cause ?? error)
      this.lost.abort()
    }
  }

  // The one-time copy: this account's object pulls, the old hub's only reads.
  async copyOldHub() {
    const old = oldHub(this.env)
    const copied = await copyHub(this.ctx.storage, (table, after) => old.readRows(table, after))
    await this.arm()
    return copied
  }

  countRows() {
    return countRows(this.ctx.storage.sql)
  }

  readRows(table: string, after: number) {
    return readRows(this.ctx.storage.sql, table, after)
  }

  // A stranger's request asks too, and records nothing, so both take the same path.
  takeSend(owner: boolean): boolean {
    return owner && this.sends()
  }

  override async alarm(): Promise<void> {
    try {
      await this.expire()
      await this.hub.runDue()
      await this.arm()
    } catch (error) {
      this.hub.note({ event: "error", where: "alarm" }, error)
      // Thrown again so it is retried, without the message the runtime would log.
      throw new Error("alarm failed")
    }
  }

  // A subscription that stopped asking has ended: what it had not read waits for another.
  private async expire(): Promise<void> {
    for (const id of this.listeners.lapsed()) await this.hub.unlisten(id, "listener_lost")
  }

  private async arm(): Promise<void> {
    const due = this.hub.nextDue()
    if (due !== undefined) await this.ctx.storage.setAlarm(Math.max(due, Date.now() + 100))
  }
}
