// Sends one generic push when a workstream newly needs the user. Opt-in: with no registered token
// nothing leaves the hub.
import type { PushProvider } from "./expo.ts"
import { PushTokens } from "./tokens.ts"

export const PUSH_TITLE = "Threadwrangler"
export const PUSH_BODY = "A workstream needs you"
// A workstream that flips back and forth does not buzz the phone each time.
const COOLDOWN_MS = 60_000
// Expo advises asking for receipts after 15 minutes and drops them after a day.
const RECEIPT_AFTER_MS = 15 * 60_000
const RECEIPT_KEEP_MS = 24 * 60 * 60_000

// What this needs of the hub.
export type Watched = {
  subscribe(
    listener: (change: { workstream: string; quiet?: boolean; woke?: boolean }) => void,
  ): () => void
  workstreamIds(): string[]
  needsUser(id: string): boolean
}

export class Push {
  readonly tokens: PushTokens
  private readonly needing = new Set<string>()
  private readonly sentAt = new Map<string, number>()
  private tickets: { id: string; token: string; at: number }[] = []
  private readonly pending = new Set<Promise<void>>()
  private readonly stop: () => void

  constructor(
    root: string,
    private readonly hub: Watched,
    private readonly provider: PushProvider,
    private readonly now: () => number = Date.now,
  ) {
    this.tokens = new PushTokens(root)
    // What already waits at start is not news.
    for (const id of hub.workstreamIds()) if (hub.needsUser(id)) this.needing.add(id)
    this.stop = hub.subscribe((c) => this.changed(c.workstream, c.quiet, c.woke))
  }

  private changed(id: string, quiet?: boolean, woke?: boolean): void {
    if (!id) return
    // After the user's own move, the next new question buzzes even within the cooldown.
    if (quiet) this.sentAt.delete(id)
    const needs = this.hub.needsUser(id)
    const fresh = needs && !this.needing.has(id)
    if (needs) this.needing.add(id)
    else this.needing.delete(id)
    if (!fresh && !woke) return
    if (quiet || this.tokens.list().length === 0) return
    if (this.now() - (this.sentAt.get(id) ?? -COOLDOWN_MS) < COOLDOWN_MS) return
    this.sentAt.set(id, this.now())
    const work = this.deliver(this.tokens.ref(id)).finally(() => this.pending.delete(work))
    this.pending.add(work)
  }

  // The workstream a push referred to, if it still exists.
  resolve(ref: string): string | undefined {
    return this.hub.workstreamIds().find((id) => this.tokens.ref(id) === ref)
  }

  private async deliver(ref: string): Promise<void> {
    await this.checkReceipts()
    for (const to of this.tokens.list()) {
      try {
        const message = { to, title: PUSH_TITLE, body: PUSH_BODY, data: { ref } }
        const outcome = await this.provider.send(message)
        if (outcome.gone) this.tokens.remove(to)
        else if (outcome.ticket) {
          this.tickets.push({ id: outcome.ticket, token: to, at: this.now() })
        }
      } catch (error) {
        console.error(`status-hub: push failed: ${(error as Error).message}`)
      }
    }
  }

  private async checkReceipts(): Promise<void> {
    this.tickets = this.tickets.filter((t) => this.now() - t.at < RECEIPT_KEEP_MS)
    const due = this.tickets.filter((t) => this.now() - t.at >= RECEIPT_AFTER_MS).slice(0, 100)
    if (due.length === 0) return
    try {
      const { done, gone } = await this.provider.receipts(due.map((t) => t.id))
      for (const t of due) if (gone.includes(t.id)) this.tokens.remove(t.token)
      this.tickets = this.tickets.filter((t) => !done.includes(t.id))
    } catch (error) {
      console.error(`status-hub: push receipts failed: ${(error as Error).message}`)
    }
  }

  // Resolves when every send started so far has finished.
  async settled(): Promise<void> {
    await Promise.all(this.pending)
  }

  close(): void {
    this.stop()
  }
}
