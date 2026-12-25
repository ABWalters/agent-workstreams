// Sends generic pushes, if the user asked for them: "needs you", throttled across all threads
// (packages/core push-throttle), and finishes. While it is quiet the news is held, and one summary
// goes out when quiet ends. Opt-in: with no registered token nothing leaves the hub.
import { join } from "node:path"
import type { Settings } from "@threadwrangler/contract"
import { type NeedsThrottle, needsDue, quietState, summaryText } from "@threadwrangler/core"
import { HubError } from "@threadwrangler/rules"
import { readJsonFile, writeJsonFile } from "../settings/file.ts"
import type { PushMessage, PushProvider } from "./expo.ts"
import { PushTokens } from "./tokens.ts"

export const PUSH_TITLE = "Threadwrangler"
export const PUSH_BODY = "A thread needs you"
export const FINISHED_BODY = "A thread finished"
// A thread that finishes over and over does not buzz the phone each time.
const COOLDOWN_MS = 60_000
// Expo advises asking for receipts after 15 minutes and drops them after a day.
const RECEIPT_AFTER_MS = 15 * 60_000
const RECEIPT_KEEP_MS = 24 * 60 * 60_000

// How often the hub looks whether something held may go now. A clock that jumps or a machine that slept is
// caught at the next look.
const TICK_MS = 20_000
const TEST_EVERY_MS = 10_000
const TEST_BODY = "Test: notifications reach this device"
// A tapped summary names no thread: it opens Home.
const HOME_REF = "home"

// "replied": a reply ended a snooze and left nothing to answer.
type News = "needs" | "finished" | "replied"
// What waits to be told, and the throttle: all in held.json.
type Held = Record<News, string[]> & NeedsThrottle & { wasQuiet: boolean }
type Rules = Pick<
  Settings,
  "quietDays" | "windows" | "zone" | "pauseUntil" | "skipUntil" | "after" | "notify"
>

const NEVER_QUIET: Rules = {
  quietDays: [],
  windows: [],
  zone: "UTC",
  pauseUntil: null,
  skipUntil: null,
  after: "summary",
  notify: { needs: false, finished: false },
}

// What this needs of the hub.
export type Watched = {
  subscribe(
    listener: (change: { thread: string; quiet?: boolean; woke?: boolean }) => void,
  ): () => void
  threadIds(): string[]
  needsUser(id: string): boolean
  owedKeys(id: string): string[]
  finished(id: string): boolean
  shelved(id: string): boolean
}

export class Push {
  readonly tokens: PushTokens
  private readonly needing = new Set<string>()
  private readonly done = new Set<string>()
  // What the user owes and has been told of, per thread. It outlasts the agent's turn, so an old
  // question coming back to them is not news.
  private readonly told = new Map<string, Set<string>>()
  // Kept in held.json so a restart neither loses news nor forgets when the phone last buzzed.
  private held: Held
  private readonly heldPath: string
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly testedAt = new Map<string, number>()
  private readonly sentAt = new Map<string, number>()
  private tickets: { id: string; token: string; at: number }[] = []
  private readonly pending = new Set<Promise<void>>()
  private readonly stop: () => void

  constructor(
    root: string,
    private readonly hub: Watched,
    private readonly provider: PushProvider,
    private readonly now: () => number = Date.now,
    private readonly rules: () => Rules = () => NEVER_QUIET,
  ) {
    this.tokens = new PushTokens(root)
    this.heldPath = join(root, "held.json")
    const { needs, finished, replied, sentAt, activeAt, wasQuiet } = readJsonFile<Held>(
      this.heldPath,
    )
    this.held = {
      needs: Array.isArray(needs) ? needs : [],
      finished: Array.isArray(finished) ? finished : [],
      replied: Array.isArray(replied) ? replied : [],
      sentAt: typeof sentAt === "number" ? sentAt : null,
      activeAt: typeof activeAt === "number" ? activeAt : null,
      wasQuiet: wasQuiet === true,
    }
    // What already waits or is finished at start is not news.
    for (const id of hub.threadIds()) {
      if (hub.needsUser(id)) this.needing.add(id)
      this.told.set(id, new Set(hub.owedKeys(id)))
      if (hub.finished(id)) this.done.add(id)
    }
    this.stop = hub.subscribe((c) => this.changed(c.thread, c.quiet, c.woke))
  }

  // Sends what was held, now and then from here on.
  start(): void {
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.timer.unref?.()
  }

  private changed(id: string, quiet?: boolean, woke?: boolean): void {
    if (!id) return
    const needing = this.hub.needsUser(id)
    const fresh = this.fresh(id, needing)
    // A thread that came back with nothing new is not counted yet, so its next question is news.
    const needs = this.turned(this.needing, id, needing && (fresh || this.needing.has(id)))
    const finished = this.turned(this.done, id, this.hub.finished(id))
    if (quiet) return
    // One push for a change: a finish that also answers a snooze is told as a finish, if wanted.
    if (finished && this.rules().notify.finished) this.announce("finished", id)
    else if (needs) this.announce("needs", id)
    else if (woke) this.announce("replied", id)
  }

  // Whether the thread owes something the user has not been told of; keeps `told` in step.
  private fresh(id: string, needing: boolean): boolean {
    const keys = this.hub.owedKeys(id)
    const known = this.told.get(id)
    const fresh = keys.length === 0 || keys.some((key) => !known?.has(key))
    if (needing) this.told.set(id, new Set(keys))
    // A thread the user put away starts over when it comes back.
    else if (this.hub.shelved(id)) this.told.delete(id)
    else this.told.set(id, new Set(keys.filter((key) => known?.has(key))))
    return fresh
  }

  // Keeps `set` in step, and says whether `id` has just joined it.
  private turned(set: Set<string>, id: string, is: boolean): boolean {
    const was = set.has(id)
    if (is) set.add(id)
    else set.delete(id)
    return is && !was
  }

  private announce(news: News, id: string): void {
    const rules = this.rules()
    if (
      !rules.notify[news === "finished" ? "finished" : "needs"] ||
      this.tokens.list().length === 0
    )
      return
    // What waited through a quiet time goes first: its "send nothing" must not drop this one.
    // A finish also goes after what is due.
    if (news === "finished" || this.held.wasQuiet) this.tick()
    if (news === "finished" && !quietState(rules, this.now()).quiet) {
      if (this.now() - (this.sentAt.get(id) ?? -COOLDOWN_MS) < COOLDOWN_MS) return
      this.sentAt.set(id, this.now())
      this.track(this.deliver(FINISHED_BODY, this.tokens.ref(id)))
      return
    }
    if (!this.held[news].includes(id)) {
      this.held[news].push(id)
      this.saveHeld()
    }
    this.tick()
  }

  // Someone is using the app: "needs you" waits until they have been away for a while.
  active(): void {
    this.held.activeAt = this.now()
    this.saveHeld()
  }

  // Unless it is quiet: one notification for what still matters and may go now.
  tick(): void {
    if (this.heldCount() === 0) return
    const rules = this.rules()
    const now = this.now()
    if (quietState(rules, now).quiet) {
      if (!this.held.wasQuiet) {
        this.held.wasQuiet = true
        this.saveHeld()
      }
      return
    }
    const afterQuiet = this.held.wasQuiet
    const { needs, finished, replied } = this.held
    const drop = afterQuiet && rules.after !== "summary"
    const done =
      !drop && rules.notify.finished ? finished.filter((id) => this.hub.finished(id)) : []
    const asking = drop || !rules.notify.needs ? [] : needs.filter((id) => this.hub.needsUser(id))
    const woken =
      drop || !rules.notify.needs
        ? []
        : replied.filter((id) => !this.hub.shelved(id) && !done.includes(id))
    const waiting = [...new Set([...asking, ...woken])]
    const due = waiting.length > 0 && needsDue(this.held, now)
    // Cleared and saved first: a crash while sending must not send it twice.
    this.held = {
      ...this.held,
      needs: due ? [] : asking,
      replied: due ? [] : woken,
      finished: [],
      wasQuiet: false,
      sentAt: due ? now : this.held.sentAt,
    }
    this.saveHeld()
    const count = due ? waiting.length : 0
    const text = summaryText(count, done.length)
    if (!text) return
    const only = count === 1 && done.length === 0 ? waiting[0] : undefined
    const single = only !== undefined && !afterQuiet
    this.track(this.deliver(single ? PUSH_BODY : text, only ? this.tokens.ref(only) : HOME_REF))
  }

  heldCount(): number {
    const { needs, finished, replied } = this.held
    return new Set([...needs, ...finished, ...replied]).size
  }

  // Sends only to the device that asks, whatever the rules say.
  async test(token: unknown): Promise<void> {
    const to = this.tokens.list().find((t) => t === token)
    if (!to) throw new HubError("this device is not registered for notifications", 404)
    if (this.now() - (this.testedAt.get(to) ?? -TEST_EVERY_MS) < TEST_EVERY_MS) {
      throw new HubError("a test was just sent; wait a moment", 429)
    }
    this.testedAt.set(to, this.now())
    try {
      const message = this.message(to, TEST_BODY, HOME_REF)
      if ((await this.provider.send(message)).gone) {
        this.tokens.remove(to)
        throw new Error("the device is gone")
      }
    } catch (error) {
      console.error(`threadwrangler: test push failed: ${(error as Error).message}`)
      throw new HubError("Not sent. The server could not reach the push service.", 502)
    }
  }

  private saveHeld(): void {
    try {
      writeJsonFile(this.heldPath, this.held)
    } catch (error) {
      console.error(`threadwrangler: could not save held.json: ${(error as Error).message}`)
    }
  }

  private track(sending: Promise<void>): void {
    const work = sending.finally(() => this.pending.delete(work))
    this.pending.add(work)
  }

  // The thread a push referred to, if it still exists.
  resolve(ref: string): string | undefined {
    return this.hub.threadIds().find((id) => this.tokens.ref(id) === ref)
  }

  // Titled with the phone's own name for this server, and saying which server it is from.
  private message(to: string, body: string, ref: string): PushMessage {
    const title = this.tokens.name(to) ?? PUSH_TITLE
    return { to, title, body, data: { ref, server: this.tokens.id() } }
  }

  private async deliver(body: string, ref: string): Promise<void> {
    await this.checkReceipts()
    for (const to of this.tokens.list()) {
      try {
        const message = this.message(to, body, ref)
        const outcome = await this.provider.send(message)
        if (outcome.gone) this.tokens.remove(to)
        else if (outcome.ticket) {
          this.tickets.push({ id: outcome.ticket, token: to, at: this.now() })
        }
      } catch (error) {
        console.error(`threadwrangler: push failed: ${(error as Error).message}`)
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
      console.error(`threadwrangler: push receipts failed: ${(error as Error).message}`)
    }
  }

  // Resolves when every send started so far has finished.
  async settled(): Promise<void> {
    await Promise.all(this.pending)
  }

  close(): void {
    clearInterval(this.timer)
    this.stop()
  }
}
