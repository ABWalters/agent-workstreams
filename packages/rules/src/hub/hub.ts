// The rules of the hub: what a thread, page, block, notification and response may be, and
// what happens when one changes. The MCP tools and the viewer are thin adapters over this class.

import { createHash } from "node:crypto"
import type { ReadRequest } from "@threadwrangler/contract"
import {
  type Archive,
  type ArchiveReason,
  type ArchiveSummary,
  type ArchiveView,
  type Batch,
  type BlockRef,
  type BlockView,
  type Comment,
  type CommentAnswer,
  type CommentStatus,
  displayStatus,
  type GroupedAsk,
  type HomeEntry,
  type HomeResponse,
  type HubEvent,
  type Interactive,
  isBatchId,
  isFileId,
  type Notification,
  type NudgeView,
  needsYou,
  type PageResponse,
  type QuestionState,
  type Resolution,
  type Response,
  type SentSend,
  type SessionSummary,
  type Settings,
  type Stale,
  type Stopped,
  sentSummary,
  storedAnswerKey,
  type Thread,
  type ThreadState,
  type ThreadView,
  type TreeNode,
  type Turn,
} from "@threadwrangler/contract"
import { TIDY_DEFAULTS } from "@threadwrangler/core"
import { guide } from "@threadwrangler/guidance"
import { askFingerprint, currentFingerprint } from "@threadwrangler/pages/fingerprint"
import {
  ADVICE,
  LIMITS,
  lengthProblem,
  markdownWarning,
  pageHint,
  pageSize,
  workProblem,
} from "@threadwrangler/pages/limits"
import { BlockError, type Described, describeBlock } from "@threadwrangler/pages/mdx"
import { covers, decisionsOn, messageFingerprint } from "@threadwrangler/pages/message"
import { messageName } from "@threadwrangler/pages/message-text"
import type { CutDecision } from "@threadwrangler/pages/settled"
import { explainTurn, turnOf } from "@threadwrangler/pages/turn"
import {
  answerKeyNow,
  answerKeys,
  blockView,
  commentsOf,
  expectOf,
  isAnswer,
  leftKeys,
  liveEvents,
  matchingAnswers,
  notesOf,
  pendingOf,
} from "@threadwrangler/pages/view"
import { expectMinutes } from "@threadwrangler/pages/work"
import { type CheckedBlock, checkBlock, nextRef, WriteRefused } from "@threadwrangler/pages/write"
import { type AnswersRead, readAnswers } from "../answers.ts"
import { archivedComments, commentAnswer, commentResolution } from "../comment-rules.ts"
import { BatchError, HubError, notFound } from "../errors.ts"
import {
  batchFacts,
  HUB_STOPPED,
  type LogFact,
  type LogSink,
  logLine,
  NO_LISTENER,
  NO_OWNER,
} from "../log.ts"
import { chooseListener } from "../routing.ts"
import { ASSET_NAME } from "./assets.ts"
import { type BlockShape, type CheckedItem, checkBatch, MAX_TEXT } from "./batch.ts"
import { type Leaving, leavingDecisions } from "./decisions.ts"
import { inlineHtml } from "./html.ts"
import { eventId, isBlockId, isThreadId, slugify } from "./ids.ts"
import { type Inventory, inventoryOf, type ListFilter, matches } from "./lifecycle.ts"
import { goalOf, relist, type Ticks, tick } from "./milestones.ts"
import { nudgesOf, nudgeViewOf } from "./nudge.ts"
import { outdatedHint } from "./outdated.ts"
import { pictureSizes } from "./picture-sizes.ts"
import type {
  DeskDeps,
  DeskPort,
  FilePort,
  HubStore,
  Listener,
  ListenerBook,
  Page,
  RootOf,
  SessionInfo,
  SessionInfoOf,
  SessionProbe,
  WakeResult,
  Waker,
} from "./ports.ts"
import { applyRead, carryRead, type PageText, pageChanges, readCounts } from "./read-marks.ts"
import { settleBlock } from "./settle.ts"
import { Shelf, TELL_MS } from "./shelf.ts"
import { NUDGE_COOLDOWN_MINUTES, nudgeText, STALE_MINUTES, staleOf } from "./stale.ts"
import { Tidy, type TidyPage } from "./tidy.ts"
import {
  countChanges,
  firedWatch,
  startWatch,
  TITLE_HINT_TEXT,
  titleHintDue,
} from "./title-hint.ts"
import { isUnread, unreadIn } from "./unread.ts"
import { Reminders, type Unupdated, unupdatedSince } from "./upkeep.ts"

// `batch` is set when a submission lands, is undone, or is sent to the session. `home` is false
// only for a page write that leaves Home's list as it was, so the viewer need not re-read Home.
export type Change = {
  // The block ids added or changed by this write, when there are any.
  blocks?: string[]
  thread: string
  home: boolean
  batch?: { id: string; state: "landed" | "undone" | "sent" | "undelivered" }
  // Set when a "start a thread" request is sent, undone or started.
  request?: { id: string; state: string }
  // Set when the settings changed; no thread did.
  settings?: boolean
  // Set when the user or the clock moved the thread: it is not news to push.
  quiet?: boolean
  // A reply ended a snooze: push even if nothing is left to answer.
  woke?: boolean
}

export type HubOptions = {
  // How long a submitted batch can still be undone before the session is woken.
  holdMs?: number
  // How much longer than the hold a send waits, so an Undo tapped as the ring ends still counts.
  graceMs?: number
  // How long a session keeps answers for a thread after its last call about it.
  leaseMs?: number
  // Wake the owning session directly when a batch has no listener (default true). With false, a
  // batch with no listener waits for an agent to subscribe.
  wakeFallback?: boolean
  now?: () => Date
  roots?: RootOf
  // Titles and directories of the main chats, for Home's session filter.
  sessionInfo?: SessionInfoOf
  // Whether OpenCode still knows a session.
  probe?: SessionProbe
  // Where the live subscriptions are kept (default: in memory).
  listening?: ListenerBook
  // Where the delivery log goes (log.ts). By default only errors are printed.
  log?: LogSink
  // Minutes without an agent write before a thread is stale (default STALE_MINUTES).
  staleMinutes?: number
  // Minutes between two nudges of one thread (default NUDGE_COOLDOWN_MINUTES).
  nudgeCooldownMinutes?: number
  // What the user set in Settings; it wins over holdMs and staleMinutes above.
  chosen?: () => Partial<Settings>
  // How long after the user archives the agent is told (default TELL_MS).
  tellMs?: number
  files?: FilePort
}

// What tidying reads when a setting is not chosen.
const TIDY_SETTINGS: Settings = {
  ...TIDY_DEFAULTS,
  quietDays: [],
  windows: [],
  zone: "UTC",
  zoneMode: "auto",
  pauseUntil: null,
  skipUntil: null,
  after: "summary",
  notify: { needs: false, finished: false },
  nudgeMinutes: STALE_MINUTES,
  undoSeconds: 5,
  languages: [],
  model: "",
}

const ACTIVE_STATES = ["active", "waiting", "blocked"] as const
const DEFAULT_HOLD_MS = 5000
const DEFAULT_LEASE_MS = 15 * 60 * 1000

// What a repeated batch POST must match: a hash of the items as the viewer sent them.
const digestOf = (items: unknown): string =>
  createHash("sha256").update(JSON.stringify(items)).digest("hex").slice(0, 16)

export { NO_LISTENER }

export type Explanation = {
  state: ThreadState
  shelf: "archived" | "snoozed" | null
  status: string
  turn: Turn
  why: string[]
  open: string[]
  stale: Stale | null
  // What tidying would do next.
  auto: { due: string | null; why: string }
  blocks: BlockRef[]
  events: HubEvent[]
  batches: Batch[]
}

export class Hub<D extends DeskPort = DeskPort> {
  private listeners = new Set<(change: Change) => void>()
  private holds = new Map<string, ReturnType<typeof setTimeout>>()
  private sends = new Set<Promise<void>>()
  // Threads whose nudge is being delivered: the cooldown holds for them from the first tap.
  private nudging = new Set<string>()
  private readonly reminders = new Reminders()
  // Batches being delivered now, so a retry cannot wake the session twice for one batch.
  private delivering = new Set<string>()
  // Agent writes per thread, in this process: a write during a wake acknowledges its send.
  private writes = new Map<string, number>()
  private readonly baseHoldMs: number
  private readonly graceMs: number
  private readonly leaseMs: number
  private readonly wakeFallback: boolean
  private readonly baseStaleMs: number
  private readonly chosen: NonNullable<HubOptions["chosen"]>
  private readonly nudgeCooldownMs: number
  // The live `answers` subscriptions, by the id the events layer gives each one.
  private readonly listening: ListenerBook
  private readonly now: () => Date
  private readonly log: LogSink
  private lastStamp = 0
  private readonly roots: RootOf
  private readonly sessionInfo: SessionInfoOf
  private readonly probe: SessionProbe
  // Sessions found to have ended. One that ended does not come back.
  private readonly ended = new Set<string>()
  // Home's "start a thread": the sessions to send to and the requests sent.
  readonly desk: D
  // The user's Snooze and Archive.
  readonly shelf: Shelf
  // Archiving and nudging by itself.
  readonly tidy: Tidy

  protected readonly files: FilePort | undefined

  constructor(
    protected readonly store: HubStore,
    private readonly wake: Waker,
    desk: (deps: DeskDeps) => D,
    options: HubOptions = {},
  ) {
    this.log =
      options.log ??
      ((line, cause) => {
        if (cause !== undefined) console.error(`threadwrangler: ${line.where ?? line.event}`, cause)
      })
    this.listening = options.listening ?? new Map<string, Listener>()
    this.baseHoldMs = options.holdMs ?? DEFAULT_HOLD_MS
    this.graceMs = options.graceMs ?? 0
    this.chosen = options.chosen ?? (() => ({}))
    this.leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS
    this.wakeFallback = options.wakeFallback ?? true
    this.baseStaleMs = (options.staleMinutes ?? STALE_MINUTES) * 60_000
    this.nudgeCooldownMs = (options.nudgeCooldownMinutes ?? NUDGE_COOLDOWN_MINUTES) * 60_000
    this.files = options.files
    this.now = options.now ?? (() => new Date())
    this.roots = options.roots ?? (async (session) => session)
    this.sessionInfo = options.sessionInfo ?? (async () => undefined)
    this.probe = options.probe ?? (async () => ({ title: "", directory: "", status: "unknown" }))
    this.shelf = new Shelf({
      store,
      now: this.now,
      tellMs: options.tellMs ?? TELL_MS,
      openQuestions: (page) => this.openQuestions(page),
      tell: (page, text) => this.tellAgent(page, text),
      changed: (id, quiet) => this.changed(id, undefined, undefined, true, quiet),
      failed: (where, thread, cause) => this.note({ event: "error", where, thread }, cause),
    })
    this.tidy = new Tidy({
      store,
      now: this.now,
      rules: () => ({ ...TIDY_SETTINGS, ...this.chosen() }),
      look: (id) => this.tidyLook(id),
      sessionGone: (page) => this.sessionsGone(page),
      nudge: (id) => this.nudge(id, undefined, true),
      archive: (id, reason, undoable) => this.shelf.autoArchive(id, reason, undoable),
      failed: (where, thread, cause) => this.note({ event: "error", where, thread }, cause),
    })
    this.desk = desk({
      holdMs: () => this.holdMs,
      graceMs: this.graceMs,
      roots: this.roots,
      now: this.now,
      emit: (request) => {
        for (const listener of this.listeners) {
          listener({ thread: request.thread ?? "", home: true, request })
        }
      },
      pages: () =>
        this.store.listIds().map((id) => {
          const page = this.store.readPage(id)
          return { owner: page.owner, holder: page.holder }
        }),
    })
  }

  // Writes one line of the delivery log. A log must never fail the work it records.
  note(fact: LogFact, cause?: unknown): void {
    try {
      this.log(logLine(fact, cause, this.now()), cause)
    } catch (error) {
      console.error("threadwrangler: could not write the delivery log", error)
    }
  }

  private saveBatch(batch: Batch): void {
    const was = this.store.readBatches(batch.thread).find((b) => b.id === batch.id)
    this.store.writeBatch(batch)
    for (const fact of batchFacts(was, batch)) this.note(fact)
  }

  // What is left of a hold, for a client whose clock may differ.
  holdLeft(holdUntil: string): number {
    return Math.max(0, Date.parse(holdUntil) - this.now().getTime())
  }

  // Holds that ended before this are over, grace and all.
  private holdCutoff(): string {
    return new Date(this.now().getTime() - this.graceMs).toISOString()
  }

  private get holdMs(): number {
    const seconds = this.chosen().undoSeconds
    return seconds === undefined ? this.baseHoldMs : seconds * 1000
  }

  private get staleMs(): number {
    const minutes = this.chosen().nudgeMinutes
    return minutes === undefined ? this.baseStaleMs : minutes * 60_000
  }

  // The instant a record is written. Strictly later than the last one, so two writes in the same
  // millisecond still order: the turn is derived from that order (hub/turn.ts).
  private stamp(): Date {
    this.lastStamp = Math.max(this.now().getTime(), this.lastStamp + 1)
    return new Date(this.lastStamp)
  }

  // Makes `session` the holder of a thread for leaseMs: answers route to it until then. Quiet:
  // a lease is not a change to the page, so Home and the viewer do not re-read.
  renewLease(id: string, session: string): void {
    this.desk.seen(session)
    const page = this.page(id)
    page.holder = { session, until: new Date(this.now().getTime() + this.leaseMs).toISOString() }
    this.store.writePage(page)
  }

  // Who owns a thread made by this session: the root of its chain, so a subagent's thread
  // still answers to the main chat. Without a session there is no owner.
  async ownerFor(
    session: string | null,
  ): Promise<{ owner: string | null; createdBy: string | null }> {
    if (!session) return { owner: null, createdBy: null }
    this.desk.seen(session)
    return { owner: await this.rootOf(session), createdBy: session }
  }

  // The root session, or the session itself when the lookup fails (logged, never silent).
  private async rootOf(session: string): Promise<string> {
    try {
      return await this.roots(session)
    } catch (error) {
      this.note({ event: "error", where: "root_session", session }, error)
      return session
    }
  }

  subscribe(listener: (change: Change) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // Tells open clients that Settings changed.
  settingsChanged(): void {
    for (const listener of this.listeners) {
      listener({ thread: "", home: false, settings: true })
    }
  }

  threadIds(): string[] {
    return this.store.listIds()
  }

  // Whether this thread waits on the user now (Home's "Needs you"). False when it is gone,
  // archived or cannot be read.
  needsUser(id: string): boolean {
    try {
      const page = this.store.readPage(id)
      if (page.archived || page.snoozed) return false
      const turn = this.turnFor(page, this.store.readEvents(id))
      const kind = displayStatus(page.state, turn).kind
      return kind === "needs" || kind === "blocked"
    } catch {
      return false
    }
  }

  // One key per thing the user owes here, so a push is not repeated for what they were already
  // told. A reworded question gets a new key.
  owedKeys(id: string): string[] {
    try {
      const failed = this.store
        .readBatches(id)
        .filter((b) => !b.nudge && b.state === "undelivered")
        .map((b) => b.id)
      const blocked = this.store.readPage(id).state === "blocked" ? ["blocked"] : []
      return [...this.waiting(id).map((w) => w.key), ...blocked, ...failed]
    } catch {
      return []
    }
  }

  // Whether the user has put this thread away, or it cannot be read.
  shelved(id: string): boolean {
    try {
      const page = this.store.readPage(id)
      return Boolean(page.archived || page.snoozed)
    } catch {
      return true
    }
  }

  // Whether this thread is finished and not archived.
  finished(id: string): boolean {
    try {
      const page = this.store.readPage(id)
      return page.state === "finished" && !page.archived
    } catch {
      return false
    }
  }

  // One thread that cannot be read is logged and left out; the rest still list.
  list(): HomeEntry[] {
    const entries: HomeEntry[] = []
    for (const id of this.store.listIds()) {
      try {
        const page = this.store.readPage(id)
        const events = this.store.readEvents(page.id)
        const turn = this.turnFor(page, events)
        entries.push({
          thread: toThread(page),
          turn,
          needsYou: displayStatus(page.state, turn).kind === "needs" ? this.unanswered(page.id) : 0,
          latestNote: notesOf(events)[0] ?? null,
          question: this.firstQuestion(page.id),
          changes: readCounts(this.pageText(page), this.store.loadReads(page.id)),
          sent: sentSummary(this.sendsOf(page.id)),
          stale: this.staleFor(page, events, turn),
          nudge: this.nudgesFor(page.id).at(-1) ?? null,
        })
      } catch (error) {
        this.note({ event: "error", where: "read_thread", thread: id }, error)
      }
    }
    // One that just came back goes to the top, as if it had been written.
    const rank = ({ thread: w }: HomeEntry) =>
      w.back && w.back.at > w.updatedAt ? w.back.at : w.updatedAt
    return entries.sort((a, b) => rank(b).localeCompare(rank(a)))
  }

  // Home's payload: every thread, and the main chats that own them with their counts. A session
  // whose title cannot be read is labelled with a short id.
  async home(): Promise<HomeResponse> {
    const all = this.list()
    const isAway = (e: HomeEntry) => !!(e.thread.archived || e.thread.snoozed)
    const entries = all.filter((e) => !isAway(e))
    const away = all.filter(isAway)
    const sessions = new Map<string, SessionSummary>()
    for (const entry of [...entries, ...away]) {
      const owner = entry.thread.owner
      if (!owner) continue
      let summary = sessions.get(owner)
      if (!summary) {
        const info = await this.sessionInfoOf(owner)
        summary = {
          id: owner,
          title: info?.title || shortId(owner),
          directory: info?.directory ?? "",
          threadCount: 0,
          needsYouCount: 0,
        }
        sessions.set(owner, summary)
      }
      if (isAway(entry)) continue
      summary.threadCount += 1
      if (needsYou(entry)) summary.needsYouCount += 1
    }
    return {
      home: entries,
      away,
      sessions: [...sessions.values()].sort((a, b) => a.title.localeCompare(b.title)),
      requests: await this.desk.views(),
    }
  }

  protected async sessionInfoOf(session: string): Promise<SessionInfo | undefined> {
    try {
      return await this.sessionInfo(session)
    } catch {
      return undefined
    }
  }

  create(input: {
    title: string
    id?: string
    summary?: string
    goal?: string | undefined
    milestones?: string[] | undefined
    owner: string | null
    createdBy?: string | null
    // The id of the "start a thread" request this answers.
    request?: string
  }): Thread {
    const title = input.title.trim()
    if (!title) throw new HubError("title is empty; give a short title")
    limited(lengthProblem("title", title, LIMITS.title, ADVICE.title, true))
    const summary = input.summary?.trim() ?? ""
    limited(lengthProblem("summary", summary, LIMITS.summary, ADVICE.summary, true))
    const id = input.id ?? this.uniqueId(slugify(title))
    if (!isThreadId(id))
      throw new HubError(`id "${id}" must be lowercase letters, digits or dashes`)
    if (this.store.has(id)) throw new HubError(`thread "${id}" already exists`)
    if (input.request) this.desk.check(input.request)
    const stamp = this.stamp().toISOString()
    const goal = input.goal === undefined ? undefined : goalOf(input.goal)
    const milestones = input.milestones && relist([], input.milestones, stamp)
    const page: Page = {
      ...(goal ? { goal } : {}),
      ...(milestones?.length ? { milestones } : {}),
      id,
      title,
      state: "active",
      summary,
      ...(summary ? { summaryAt: stamp } : {}),
      owner: input.owner,
      createdBy: input.createdBy ?? input.owner,
      createdAt: stamp,
      updatedAt: stamp,
      blocks: [],
      titleWatch: startWatch(),
      ...(input.request ? { request: input.request } : {}),
    }
    this.store.writePage(page)
    if (input.request) this.desk.start(input.request, id)
    this.changed(id)
    return toThread(page)
  }

  get(id: string): Thread {
    return toThread(this.page(id))
  }

  // A new summary is new words, with their own time; the same one again is not.
  private summarise(page: Page, summary: string): void {
    const next = summary.trim()
    if (next === page.summary) return
    page.summary = next
    page.summaryAt = this.stamp().toISOString()
  }

  setState(
    id: string,
    state: (typeof ACTIVE_STATES)[number],
    summary?: string,
    plan: { goal?: string | undefined; milestones?: string[] | undefined } = {},
  ): Thread {
    if (!ACTIVE_STATES.includes(state)) throw new HubError("use finish_thread to finish a thread")
    if (summary !== undefined) summaryLimit(summary)
    const page = this.page(id)
    if (state === "waiting" && this.unanswered(id) === 0) {
      throw new HubError(
        `${id} has no open question or action, so the user has nothing to do. Add an Ask, Asks, ActionRequired or Message block (put_block), then set waiting. An open one already shows "Waiting on you".`,
      )
    }
    // Both are checked before the page changes.
    const goal = plan.goal === undefined ? page.goal : goalOf(plan.goal)
    const milestones =
      plan.milestones && relist(page.milestones ?? [], plan.milestones, this.stamp().toISOString())
    if (goal) page.goal = goal
    else delete page.goal
    if (milestones?.length) page.milestones = milestones
    else if (milestones) delete page.milestones
    page.state = state
    if (summary !== undefined) this.summarise(page, summary)
    const woke = state !== "active" && this.answersSend(page)
    this.touch(page)
    this.store.appendEvent(id, {
      type: "state",
      id: eventId(this.stamp()),
      at: page.updatedAt,
      state,
      summary,
    })
    this.changed(id, undefined, undefined, true, false, woke)
    return toThread(page)
  }

  finish(id: string, summary?: string): Thread {
    // The last copy, while the repo is likely still there.
    this.refreshFiles(this.page(id))
    if (summary !== undefined) summaryLimit(summary)
    const page = this.page(id)
    const working = page.blocks.filter((b) => b.kind === "WorkInProgress").map((b) => b.id)
    if (working.length > 0) {
      throw new HubError(
        `${id} still shows work in progress (${working.join(", ")}). Replace each with its result or remove it, then finish.`,
      )
    }
    page.state = "finished"
    if (summary !== undefined) this.summarise(page, summary)
    const leaving = this.leaving(page)
    this.place(page, this.prepareBlock(id, "finished", "<Finished />", { internal: true }))
    if (this.sweep(page, leaving, ["finished"], this.stamp())) {
      page.revision = (page.revision ?? 0) + 1
    }
    const woke = this.answersSend(page)
    this.touch(page)
    this.store.appendEvent(id, {
      type: "state",
      id: eventId(this.stamp()),
      at: page.updatedAt,
      state: "finished",
      summary,
    })
    this.changed(id, undefined, undefined, true, false, woke)
    return toThread(page)
  }

  // The note, and the milestones it moves, in one write. A bad number saves neither.
  notify(id: string, text: string, ticks: Ticks = {}): Notification {
    const body = text.trim()
    if (!body) throw new HubError("notification is empty; send a short note")
    limited(lengthProblem("notification", body, LIMITS.notification, ADVICE.notification))
    const page = this.page(id)
    if (ticks.done?.length || ticks.now) {
      page.milestones = tick(page.milestones ?? [], ticks, this.stamp().toISOString())
      this.store.writePage(page)
    }
    const note: Notification = {
      type: "notification",
      id: eventId(this.stamp()),
      at: this.stamp().toISOString(),
      text: body,
    }
    this.store.appendEvent(id, note)
    this.wroteAgent(id)
    this.changed(id)
    return note
  }

  getPage(id: string): {
    thread: Thread
    blocks: { id: string; kind: string; mdx: string }[]
  } {
    const page = this.page(id)
    return {
      thread: toThread(page),
      blocks: page.blocks.map((b) => ({ id: b.id, kind: b.kind, mdx: this.readBlock(id, b.id) })),
    }
  }

  // `warnings` are soft: the block is saved, and the agent is told what to tighten.
  putBlock(
    id: string,
    block: string,
    mdx: string,
    after?: string | null,
  ): { kind: string; interactive: Interactive | null; warnings: string[] } {
    const page = this.page(id)
    const leaving = this.leaving(page)
    const prepared = this.prepareBlock(id, block, mdx, { gone: leaving.shown })
    const room = this.checkRoom(page, [prepared], leaving)
    this.requireApproval(id, prepared)
    const at = this.stamp()
    const removed = this.settle(page, prepared, at, leaving)
    const revision = (page.revision ?? 0) + 1
    const marked = prepared.source.trim() !== "" && this.place(page, prepared, after, at, revision)
    const swept = this.sweep(page, leaving, [block], at)
    if (marked || removed || swept) page.revision = revision
    const away = page.archived !== undefined
    const acked = this.touch(page)
    const ended = this.shelf.newQuestions(id)
    const gone = prepared.source.trim() === "" || swept
    const home = marked || gone || acked || ended || away
    this.changed(id, undefined, marked ? [block] : [], home)
    return {
      kind: prepared.kind,
      interactive: prepared.interactive,
      warnings: [...prepared.warnings, ...room],
    }
  }

  // Blocks added since the user last read the page; 0 for a page never opened.
  newBlocks(id: string): number {
    const page = this.page(id)
    return readCounts(this.pageText(page), this.store.loadReads(id)).fresh
  }

  // What differs from what the user last read, and the user's reads (hub/reads.ts).
  markRead(id: string, request: ReadRequest): void {
    const page = this.page(id)
    const at = this.stamp().toISOString()
    const next = applyRead(this.pageText(page), this.store.loadReads(id), request, at)
    if (!next) return
    this.store.saveReads(id, next)
    this.changed(id)
  }

  private pageText(page: Page): PageText {
    return {
      blocks: page.blocks,
      updatedAt: page.updatedAt,
      sends: this.store
        .readBatches(page.id)
        .filter((b) => !b.nudge && b.state !== "undone")
        .map((b) => b.at)
        .sort(),
      text: (block) => this.readBlock(page.id, block),
    }
  }

  // Puts several blocks in order, all or nothing: every block is checked before the page changes.
  // With reset, the current blocks are archived first, so the page becomes exactly these.
  putBlocks(
    id: string,
    items: { id: string; mdx: string }[],
    reset = false,
  ): { id: string; kind: string; warnings: string[] }[] {
    const page = this.page(id)
    const seen = new Set<string>()
    const leaving = this.leaving(page)
    const prepared = items.map((item) => {
      if (seen.has(item.id)) throw new HubError(`block "${item.id}" is listed twice`)
      seen.add(item.id)
      return this.prepareBlock(id, item.id, item.mdx, { gone: leaving.shown })
    })
    const room = this.checkRoom(page, prepared, leaving, reset)
    for (const block of prepared) this.requireApproval(id, block)
    const at = this.stamp()
    const cleared = reset && page.blocks.length > 0
    // What a reset takes off, so a block it puts back unchanged keeps its revision.
    const previous = new Map(
      (cleared ? page.blocks : []).map((ref) => [
        ref.id,
        { source: leaving.blocks.get(ref.id)?.live, ref },
      ]),
    )
    if (cleared) this.archive(page, "reset", at, page.blocks)
    const marked: string[] = []
    const revision = (page.revision ?? 0) + 1
    let changed = [...previous.keys()].some((old) => !seen.has(old))
    for (const block of prepared) {
      if (this.settle(page, block, at, leaving)) changed = true
      if (block.source.trim() === "") continue
      const same = previous.get(block.block)
      const kept = same?.source === block.source ? same.ref : undefined
      const placed = this.place(page, block, undefined, at, kept?.revision ?? revision, kept)
      // A reset that rewords running work, or puts its result in, keeps when it started.
      const ref = page.blocks.find((b) => b.id === block.block)
      const restarted = block.kind === "WorkInProgress" && same?.ref.kind !== "WorkInProgress"
      if (ref && same?.ref.started && !restarted) ref.started = same.ref.started
      if (placed) {
        marked.push(block.block)
        if (!kept) changed = true
      }
    }
    // A reset has already archived every block it did not put back.
    const touched = [...previous.keys(), ...seen]
    const swept = this.sweep(page, leaving, touched, at)
    if (changed || swept) page.revision = revision
    const away = page.archived !== undefined
    const acked = this.touch(page)
    const ended = this.shelf.newQuestions(id)
    // A reset, a removal, a placed block, an acknowledged send or a return from the archive can
    // change Home's counts and list; nothing else does.
    const removed = cleared || swept || prepared.some((b) => b.source.trim() === "")
    const home = removed || marked.length > 0 || acked || ended || away
    this.changed(id, undefined, marked, home)
    // The page hint is about the write as a whole, so it is given once: with the first block.
    return prepared.map(({ block, kind, warnings }, i) => ({
      id: block,
      kind,
      warnings: i === 0 ? [...warnings, ...room] : warnings,
    }))
  }

  private leaving(page: Page): Leaving {
    const blocks = page.blocks.map((b) => ({ id: b.id, source: this.readBlock(page.id, b.id) }))
    return leavingDecisions(blocks, page.shownDecisions)
  }

  // Archives the Decisions a written block loses. A block left with nothing leaves the page (its
  // earlier version is archived with its comments, as a removal). True when it did.
  private settle(page: Page, prepared: Prepared, at: Date, leaving: Leaving): boolean {
    const existing = page.blocks.find((b) => b.id === prepared.block)
    const removed = prepared.source.trim() === "" && existing !== undefined
    if (removed) this.retire(page, existing, at, leaving)
    // The written version first (it may say what was done), then those it left out. One that had
    // already left the page and is sent again is dropped without a second copy.
    const sent = prepared.settled.filter((d) => leaving.onPage(d.key) || !leaving.shown(d.key))
    const before = leaving.blocks.get(prepared.block)?.cut ?? []
    this.archiveDecisions(page, prepared.block, [...sent, ...before], leaving)
    return removed
  }

  // Takes a block off the page. One that held only Decisions, with no comments, gets no copy of its
  // own: the Decisions are archived, and a second copy would show each of them twice.
  private retire(page: Page, ref: BlockRef, at: Date, leaving: Leaving): void {
    const only = leaving.blocks.get(ref.id)?.live === ""
    if (!only || archivedComments(ref, this.store.readEvents(page.id)).length > 0) {
      this.archive(page, "removed", at, [ref])
      return
    }
    this.store.removeBlock(page.id, ref.id)
    page.blocks = page.blocks.filter((b) => b.id !== ref.id)
  }

  // The agent wrote to the page, so the Decisions on the blocks it did not write leave it too.
  // `touched` blocks are dealt with by the write itself. True when a block changed.
  private sweep(page: Page, leaving: Leaving, touched: string[], at: Date): boolean {
    let changed = false
    for (const [block, { live, cut }] of leaving.blocks) {
      const ref = page.blocks.find((b) => b.id === block)
      if (!ref || cut.length === 0 || touched.includes(block)) continue
      changed = true
      const was = { version: ref.version, mdx: this.readBlock(page.id, block) }
      if (live === "") this.retire(page, ref, at, leaving)
      else {
        const { kind } = describeBlock(block, live, { internal: true })
        this.place(page, { block, kind, source: live }, undefined, at, ref.revision ?? 0)
        // Losing a Decision is not news to the user.
        const version = page.blocks.find((b) => b.id === block)?.version ?? was.version
        const now = { version, mdx: live, at: at.toISOString() }
        const reads = carryRead(this.store.loadReads(page.id), block, was, now)
        if (reads) this.store.saveReads(page.id, reads)
      }
      this.archiveDecisions(page, block, cut, leaving)
    }
    page.shownDecisions = leaving.remember()
    return changed
  }

  private archiveDecisions(page: Page, block: string, cut: CutDecision[], leaving: Leaving): void {
    const fresh = cut.filter((d) => {
      if (leaving.archived.has(d.key)) return false
      leaving.archived.add(d.key)
      return true
    })
    if (fresh.length === 0) return
    page.titleWatch = countChanges(page.titleWatch ?? startWatch(), { answered: fresh.length })
    const stamp = this.stamp()
    this.store.writeArchive(page.id, {
      id: eventId(stamp),
      at: stamp.toISOString(),
      reason: "removed",
      blocks: fresh.map((d, i) => ({
        id: `${block}-${i + 1}`,
        kind: "Decision",
        mdx: d.mdx,
        comments: [],
      })),
    })
  }

  // Refuses a write that adds WorkInProgress past its limit, before anything changes. Returns the
  // soft hint when the page is over its block or prose limits once the write is in (it is saved).
  private checkRoom(page: Page, prepared: Prepared[], leaving: Leaving, reset = false): string[] {
    const current = new Map(page.blocks.map((b) => [b.id, this.readBlock(page.id, b.id)]))
    const next = new Map<string, string>()
    for (const [id, { live }] of reset ? [] : leaving.blocks) if (live !== "") next.set(id, live)
    for (const block of prepared) {
      if (block.source.trim() !== "") next.set(block.block, block.source)
      else next.delete(block.block)
    }
    const after = pageSize(next.values())
    limited(workProblem(pageSize(current.values()), after))
    const hint = pageHint(after)
    return hint ? [hint] : []
  }

  // Names the live blocks left unchanged for several revisions, except those still waiting on the
  // user. Empty when there is nothing to ask about.
  outdatedHint(id: string): string {
    const page = this.page(id)
    const answered = this.answeredKeys(page)
    const revision = page.revision ?? 0
    return outdatedHint(
      page.blocks.flatMap((ref) => {
        const source = this.readBlock(id, ref.id)
        const { interactive } = describeBlock(ref.id, source, { internal: true })
        if (pendingOf(ref.id, interactive, answered) > 0) return []
        return [{ id: ref.id, age: revision - (ref.revision ?? 0), source }]
      }),
    )
  }

  // Archives the block with its comments, then takes it off the page.
  removeBlock(id: string, block: string): void {
    const page = this.page(id)
    const ref = page.blocks.find((b) => b.id === block)
    if (!ref) throw notFound(`block "${block}" in ${id}`)
    const leaving = this.leaving(page)
    const at = this.stamp()
    this.archive(page, "removed", at, [ref])
    this.sweep(page, leaving, [block], at)
    page.revision = (page.revision ?? 0) + 1
    page.titleWatch = countChanges(page.titleWatch ?? startWatch(), { removed: 1 })
    this.touch(page)
    this.changed(id)
  }

  // The title hint for an agent's page write, or "" when none is due. Giving it records the hint,
  // so the caller appends it to that one reply (title-hint.ts).
  titleHint(id: string): string {
    const page = this.page(id)
    const watch = page.titleWatch ?? startWatch()
    const now = this.now()
    if (!titleHintDue(watch, now.getTime())) return ""
    page.titleWatch = firedWatch(watch, now.toISOString())
    this.store.writePage(page)
    return TITLE_HINT_TEXT
  }

  moveBlock(id: string, block: string, after: string | null): void {
    const page = this.page(id)
    const at = page.blocks.findIndex((b) => b.id === block)
    if (at < 0) throw notFound(`block "${block}" in ${id}`)
    const rest = page.blocks.filter((b) => b.id !== block)
    rest.splice(this.indexAfter(rest, after, block), 0, page.blocks[at] as BlockRef)
    page.blocks = rest
    if (this.sweep(page, this.leaving(page), [], this.stamp())) {
      page.revision = (page.revision ?? 0) + 1
    }
    this.touch(page)
    this.changed(id)
  }

  // The agent answers inside one comment.
  replyToComment(id: string, comment: string, text: string): CommentAnswer {
    const page = this.page(id)
    const at = this.stamp()
    const stamp = { id: eventId(at), at: at.toISOString() }
    const reply = commentAnswer(this.commentOn(page, comment), text, stamp)
    const woke = this.shelf.replied(page)
    if (woke) this.store.writePage(page)
    this.store.appendEvent(id, reply)
    this.wroteAgent(id)
    this.changed(id, undefined, undefined, true, false, woke)
    return reply
  }

  // The user resolves or reopens one comment. Nothing is sent: the agent sees it when it reads.
  setCommentResolved(id: string, comment: string, resolved: boolean): Resolution {
    const page = this.page(id)
    const at = this.stamp()
    const stamp = { id: eventId(at), at: at.toISOString() }
    const resolution = commentResolution(this.commentOn(page, comment), resolved, stamp)
    this.store.appendEvent(id, resolution)
    this.changed(id)
    return resolution
  }

  private commentOn(page: Page, comment: string) {
    const events = this.store.readEvents(page.id)
    return { thread: page.id, blocks: this.placesOf(page), events, comment }
  }

  // Everything a comment can be on: the page's blocks and its files.
  protected placesOf(page: Page): BlockRef[] {
    return [...page.blocks, ...(this.files?.refs(page.id) ?? [])]
  }

  protected refreshFiles(page: Page): void {
    // A finished thread keeps the copies it ended with.
    if (page.state !== "finished") this.files?.refresh(page.id)
  }

  // Marks the comments on one block (or every block) resolved. Comments made later stay open.
  resolveComments(id: string, target?: string, file?: string): Resolution {
    const page = this.page(id)
    const places = this.placesOf(page)
    const attached = file && this.files?.list(id).find((f) => f.path === file)
    if (file !== undefined && !attached) throw notFound(`attached file "${file}" in ${id}`)
    const block = attached ? attached.id : target
    if (block !== undefined && !places.some((b) => b.id === block)) {
      throw notFound(`block "${block}" in ${id}`)
    }
    // Resolving an open comment is the agent's reply to it.
    const events = liveEvents(places, this.store.readEvents(id))
    const closes = places
      .filter((b) => block === undefined || b.id === block)
      .some((b) => commentsOf(b, events).some((t) => t.status !== "resolved"))
    const woke = closes && this.shelf.replied(page)
    if (woke) this.store.writePage(page)
    const at = this.stamp()
    const resolution: Resolution = {
      type: "resolve",
      id: eventId(at),
      at: at.toISOString(),
      block: block ?? null,
    }
    this.store.appendEvent(id, resolution)
    this.wroteAgent(id)
    this.changed(id, undefined, undefined, true, false, woke)
    return resolution
  }

  // A state change that hands back to the user replies to their message, once they sent one the
  // agent was given. True when that ends a snooze.
  private answersSend(page: Page): boolean {
    const given = this.store
      .readBatches(page.id)
      .some((b) => !b.nudge && (b.state === "sent" || b.pickedAt))
    return given && this.shelf.replied(page)
  }

  // Every thread with the facts the cleanup skill judges by. Archived ones are listed only when
  // the filter asks for them. Reads only: nothing here renews a lease or writes a file.
  inventory(filter: ListFilter = {}): Inventory[] {
    const now = this.now()
    const found: Inventory[] = []
    for (const entry of this.list()) {
      const id = entry.thread.id
      const page = this.page(id)
      const events = this.store.readEvents(id)
      const live = liveEvents(this.placesOf(page), events)
      const waiting = needsYou(entry)
      const item = inventoryOf({
        thread: entry.thread,
        turn: entry.turn,
        waiting,
        needsYou: entry.needsYou,
        events,
        comments: page.blocks.flatMap((ref) => commentsOf(ref, live)),
        holder: page.holder ?? null,
        now,
      })
      if (matches(item, filter)) found.push(item)
    }
    return found
  }

  // Changes the title or the one-line summary. Not a page write: the age and the Sent card stay as
  // they are, so tidying a stale thread does not make it look fresh.
  rename(id: string, change: { title?: string; summary?: string }): Thread {
    const page = this.page(id)
    if (change.title !== undefined) {
      const title = change.title.trim()
      if (!title) throw new HubError("title must be 1 to 120 characters")
      limited(lengthProblem("title", title, LIMITS.title, ADVICE.title, true))
      // A new name starts the count again: the thread now says what it is about.
      if (title !== page.title) page.titleWatch = startWatch()
      page.title = title
    }
    if (change.summary !== undefined) {
      summaryLimit(change.summary)
      this.summarise(page, change.summary)
    }
    this.shelf.agentWrote(page)
    this.store.writePage(page)
    this.changed(id)
    return toThread(page)
  }

  // Shelves a thread: hidden from Home, everything kept, undone by unarchiveThread. It
  // refuses while an agent holds the lease, unless forced: someone is working on it.
  archiveThread(id: string, reason: string, force = false): Thread {
    const page = this.page(id)
    if (page.archived) throw new HubError(`${id} is already archived`, 409)
    const why = reason.trim()
    if (!why) throw new HubError("give a reason for archiving")
    const leaseUntil = page.holder ? Date.parse(page.holder.until) : 0
    if (!force && leaseUntil > this.now().getTime()) {
      throw new HubError(
        `${id} is being worked on (a session called the server about it before ${page.holder?.until}). Wait for the lease to end or pass force: true.`,
        409,
      )
    }
    page.archived = { at: this.stamp().toISOString(), reason: why }
    page.snoozed = undefined
    this.store.writePage(page)
    this.changed(id)
    return toThread(page)
  }

  unarchiveThread(id: string): Thread {
    const page = this.page(id)
    if (!page.archived) throw new HubError(`${id} is not archived`, 409)
    page.archived = undefined
    this.store.writePage(page)
    this.changed(id)
    return toThread(page)
  }

  // Removes a thread and every file under it, for good. Two guards: it must be archived first,
  // and `confirm` must repeat its id, so one stray call cannot do it.
  deleteThread(id: string, confirm: string): void {
    const page = this.page(id)
    if (!page.archived) {
      throw new HubError(`archive ${id} first; only an archived thread can be deleted`, 409)
    }
    if (confirm !== id) {
      throw new HubError(`confirm must equal the thread id "${id}"; nothing was deleted`)
    }
    for (const batch of this.store.readBatches(id)) this.cancelHold(batch.id)
    this.shelf.forget(id)
    this.store.removeThread(id)
    this.changed(id)
  }

  archiveView(id: string, archiveId: string): ArchiveView {
    const page = this.page(id)
    const archive = this.store.readArchives(id).find((a) => a.id === archiveId)
    if (!archive) throw notFound(`archive "${archiveId}" of ${id}`)
    const view = {
      thread: toThread(page),
      archive: summaryOf(archive),
      blocks: archive.blocks.map((b) => {
        const described = describeBlock(b.id, b.mdx, { internal: true })
        const block: BlockView = {
          id: b.id,
          kind: b.kind,
          version: 0,
          createdAt: archive.at,
          updatedAt: archive.at,
          tree: described.tree,
          interactive: described.interactive,
          answered: false,
          chosen: [],
          changed: null,
          comments: [],
        }
        return { block, comments: b.comments }
      }),
    }
    return { ...view, sizes: this.sizesOf(id, view.blocks) }
  }

  private sizesOf(id: string, shown: unknown) {
    return pictureSizes(shown, (name) => this.store.assetBytes(id, name))
  }

  // Stores a whole batch at once, then holds the wake of the owning session for holdMs. Any bad
  // item rejects the batch and nothing is stored. With `clientId`, a batch id the viewer made: a
  // POST again with the same id and items gets the batch already stored, with no second wake.
  submitBatch(id: string, rawItems: unknown, clientId?: string): Batch {
    if (clientId !== undefined) {
      if (!isBatchId(clientId)) throw new HubError(`"${clientId}" is not a batch id (a ULID)`)
      const known = this.getBatch(clientId)
      if (known) return this.repeatBatch(known, id, rawItems)
    }
    const page = this.page(id)
    const events = liveEvents(this.placesOf(page), this.store.readEvents(id))
    const checked = checkBatch(
      rawItems,
      (block) => this.shapeOf(page, block, events),
      answerKeys(events),
      leftKeys(events),
      (file, anchor) => {
        if (!this.files) throw new Error("no such file")
        return this.files.commentTarget(id, file, anchor)
      },
    )
    this.requireImages(id, checked)
    const at = this.stamp()
    const batchId = clientId ?? eventId(at)
    const seq = Math.max(0, ...this.store.readBatches(id).map((b) => b.seq)) + 1
    // A reply to a finished thread reopens it, and every reply held with it says so.
    const reopened =
      page.state === "finished" ||
      this.store.readBatches(id).some((b) => b.state === "held" && reopens(b))
    const prompt = batchPrompt(page, batchId, checked, reopened)
    const responses = checked.map((item) => ({
      ...responseOf(id, batchId, at, item),
      ...(reopened ? { reopened } : {}),
    }))
    const batch: Batch = {
      id: batchId,
      thread: id,
      seq,
      at: at.toISOString(),
      holdUntil: new Date(at.getTime() + this.holdMs).toISOString(),
      state: "held",
      items: checked.length,
      prompt,
      wake: null,
      responses,
      ...(clientId !== undefined ? { digest: digestOf(rawItems) } : {}),
    }
    // The batch record goes first: a crash before its events are written is repaired on start.
    this.saveBatch(batch)
    for (const response of responses) this.store.appendEvent(id, response)
    if (page.state === "finished") this.reopen(id)
    this.changed(id, { id: batchId, state: "landed" })
    this.holds.set(
      batchId,
      setTimeout(() => void this.send(id, batchId), Math.max(0, this.holdMs + this.graceMs)),
    )
    return batch
  }

  // The user replied to a finished thread: it is in progress again, with the agent. No state event
  // is added, so this does not count as the agent writing, and Undo only has to put it back.
  private reopen(thread: string): void {
    const page = this.page(thread)
    page.state = "active"
    page.archived = undefined
    page.blocks = page.blocks.filter((b) => b.id !== "finished")
    this.store.removeBlock(thread, "finished")
    this.store.writePage(page)
    // The finish summary is status, not content: no "Removed" line, and the next finish is news.
    const reads = this.store.loadReads(thread)
    if (reads) {
      delete reads.blocks.finished
      delete reads.marks.finished
      this.store.saveReads(thread, reads)
    }
  }

  // Undo of the reply that reopened a thread finishes it again, unless the agent has written to the
  // page since the reply (a block counts, not only a state) or another reply since the finish is
  // still there.
  private refinish(thread: string, reopenedAt: string): void {
    const page = this.page(thread)
    const last = this.store
      .readEvents(thread)
      .filter((e) => e.type === "state")
      .at(-1)
    if (page.state !== "active" || last?.state !== "finished") return
    if (Date.parse(page.updatedAt) > Date.parse(reopenedAt)) return
    const others = this.store.readBatches(thread)
    if (others.some((b) => !b.nudge && b.state !== "undone" && b.at >= last.at)) return
    page.state = "finished"
    this.place(page, this.prepareBlock(thread, "finished", "<Finished />", { internal: true }))
    this.store.writePage(page)
  }

  // Every picture an item names must already be stored in the thread.
  private requireImages(id: string, items: CheckedItem[]): void {
    const errors: { index: number; error: string }[] = []
    items.forEach((item, index) => {
      const images = "images" in item ? (item.images ?? []) : []
      const missing = images.find((name) => !this.assetPath(id, name))
      if (missing)
        errors.push({ index, error: `image "${missing}" was not uploaded; attach it again` })
    })
    if (errors.length > 0) throw new BatchError(errors)
  }

  // The stored batch for a repeated POST. It must be the same batch: same thread, same items,
  // and not undone.
  private repeatBatch(known: Batch, thread: string, rawItems: unknown): Batch {
    if (known.thread !== thread) {
      throw new HubError(`batch "${known.id}" belongs to another thread`, 409)
    }
    if (known.state === "undone") throw new HubError(`batch "${known.id}" was undone`, 409)
    if (known.digest !== digestOf(rawItems)) {
      throw new HubError(`batch "${known.id}" was stored with other items`, 409)
    }
    return known
  }

  // Removes a held batch and its items, and cancels the wake. Only a batch still in its hold can
  // be undone. Undoing an undone batch is a no-op, so a repeated undo gets the same result.
  undoBatch(batchId: string): void {
    const batch = this.getBatch(batchId)
    if (!batch) throw notFound(`batch "${batchId}"`)
    if (batch.state === "undone") return
    if (batch.state !== "held" || this.holdCutoff() >= batch.holdUntil) {
      throw new HubError(`batch "${batchId}" was already sent; it can no longer be undone`, 409)
    }
    this.cancelHold(batchId)
    // The state is written first: if the process stops before the events are removed, the next
    // start removes them (repairBatches), so an undone batch never comes back.
    this.saveBatch({ ...batch, state: "undone" })
    this.store.removeEvents(batch.thread, (e) => e.type === "response" && e.batch === batchId)
    if (reopens(batch)) this.refinish(batch.thread, batch.at)
    this.changed(batch.thread, { id: batchId, state: "undone" })
  }

  // Sends every held batch now and waits for the wakes. Called on start, so a batch held across a
  // restart still wakes its session. Also repairs batches cut short by a crash, retries the
  // undelivered batches, and moves owners to their root sessions. One unreadable thread or
  // batch is logged and skipped; it does not stop the others.
  async flushHeld(): Promise<void> {
    for (const id of this.store.listIds()) {
      try {
        this.repairBatches(id)
        this.backfillAcks(id)
        await this.currentOwner(this.store.readPage(id))
        this.releaseEventRoutes(id)
        for (const batch of this.store.readBatches(id)) {
          if (batch.nudge) {
            // A nudge cut short by a stop is never retried. It is settled as failed, so it cannot
            // hold the answers cursor of a subscription.
            if (batch.state === "held") {
              const wake = { delivered: false, reason: HUB_STOPPED }
              this.saveBatch({ ...batch, state: "undelivered", wake })
            }
            continue
          }
          if (batch.state === "held" || batch.state === "undelivered") void this.send(id, batch.id)
        }
      } catch (error) {
        this.note({ event: "error", where: "start_thread", thread: id }, error)
      }
    }
    await this.desk.flushHeld()
    this.shelf.start()
    while (this.sends.size > 0) await Promise.all([...this.sends])
  }

  // Subscriptions do not survive a restart, so a batch routed to one and not yet read waits again.
  // Whoever subscribes next gets it.
  private releaseEventRoutes(id: string): void {
    for (const batch of this.store.readBatches(id)) {
      if (batch.nudge || batch.state !== "sent" || batch.wake?.via !== "event") continue
      if (batch.pickedAt) continue
      if (batch.ackedAt) continue
      const { listener: _listener, sentAt: _sentAt, ...rest } = batch
      const wake = { delivered: false, reason: NO_LISTENER }
      this.saveBatch({ ...rest, state: "undelivered", wake })
    }
  }

  // Puts a batch back to waiting for a listener. It takes the next batch number: a subscription
  // that already read past the old number (because the batch was routed to someone else) would
  // otherwise never be told of it.
  private requeue(id: string, batch: Batch): void {
    const { listener: _listener, sentAt: _sentAt, ...rest } = batch
    const seq = Math.max(0, ...this.store.readBatches(id).map((b) => b.seq)) + 1
    const wake = { delivered: false, reason: NO_LISTENER }
    this.saveBatch({ ...rest, seq, state: "undelivered", wake })
  }

  // Makes the event log agree with the batch records: a stored batch's events are appended when
  // they are missing, and an undone batch's events are removed.
  private repairBatches(id: string): void {
    const events = this.store.readEvents(id)
    const present = new Set(events.map((e) => e.id))
    for (const batch of this.store.readBatches(id)) {
      try {
        if (batch.state === "undone") {
          if (events.some((e) => e.type === "response" && e.batch === batch.id)) {
            this.store.removeEvents(id, (e) => e.type === "response" && e.batch === batch.id)
          }
          continue
        }
        for (const response of batch.responses) {
          if (!present.has(response.id)) this.store.appendEvent(id, response)
        }
      } catch (error) {
        this.note({ event: "error", where: "repair_batch", thread: id, batch: batch.id }, error)
      }
    }
  }

  // Sends stored before ackedAt existed have none. A sent batch is answered by the first agent write
  // after its sentAt: a page change, a note, a state change or a resolution. Found on start.
  private backfillAcks(id: string): void {
    const page = this.store.readPage(id)
    const writes = [
      page.updatedAt,
      ...this.store
        .readEvents(id)
        .filter((e) => isAgentWrite(e))
        .map((e) => e.at),
    ].map((at) => Date.parse(at))
    for (const batch of this.store.readBatches(id)) {
      if (batch.nudge || batch.state !== "sent" || batch.ackedAt || !batch.sentAt) continue
      const after = Date.parse(batch.sentAt)
      const later = writes.filter((t) => t > after)
      if (later.length === 0) continue
      this.saveBatch({ ...batch, ackedAt: new Date(Math.min(...later)).toISOString() })
    }
  }

  private cancelHold(batchId: string): void {
    const timer = this.holds.get(batchId)
    if (timer) clearTimeout(timer)
    this.holds.delete(batchId)
  }

  private send(thread: string, batchId: string): Promise<void> {
    this.cancelHold(batchId)
    const run = this.deliver(thread, batchId).catch((error) =>
      this.note({ event: "error", where: "deliver", thread, batch: batchId }, error),
    )
    this.sends.add(run)
    void run.finally(() => this.sends.delete(run))
    return run
  }

  // Routes a batch once its hold is over. A subscribed listener gets it (see chooseListener); with
  // none, the owning session is woken directly when the fallback is on, else the batch waits for an
  // agent to subscribe. The wake prompt says where the batch went.
  private async deliver(thread: string, batchId: string): Promise<void> {
    if (this.delivering.has(batchId)) return
    this.delivering.add(batchId)
    try {
      await this.deliverOnce(thread, batchId)
    } finally {
      this.delivering.delete(batchId)
    }
  }

  private async deliverOnce(thread: string, batchId: string): Promise<void> {
    const batch = this.store.readBatches(thread).find((b) => b.id === batchId)
    if (batch?.state !== "held" && batch?.state !== "undelivered") return
    const writes = this.writes.get(thread) ?? 0
    const owner = await this.currentOwner(this.page(thread))
    const page = this.page(thread)
    const listener = chooseListener(this.listenersOf(page.id), owner, this.freshHolder(page))
    if (listener !== undefined) {
      const sentAt = this.stamp().toISOString()
      const wake = { delivered: true, via: "event" as const }
      this.saveBatch({ ...batch, state: "sent", wake, listener, sentAt })
      this.changed(thread, { id: batchId, state: "sent" })
      return
    }
    if (!this.wakeFallback) {
      const wake = { delivered: false, reason: NO_LISTENER }
      this.saveBatch({ ...batch, state: "undelivered", wake })
      this.changed(thread, { id: batchId, state: "undelivered" })
      return
    }
    const holder = this.freshHolder(this.page(thread))
    const routes: { session: string; line: string }[] = []
    if (holder && holder !== owner) {
      routes.push({ session: holder, line: routeLine("Subagent") })
    }
    if (owner) {
      routes.push({
        session: owner,
        line: routeLine(routes.length > 0 ? "Fallback" : "Main"),
      })
    }
    let wake: WakeResult = { delivered: false, reason: NO_OWNER }
    for (const route of routes) {
      const text = batch.nudge ? batch.prompt : withRoute(batch.prompt, route.line)
      wake = await this.wakeSafely(route.session, text)
      if (wake.delivered) break
    }
    // The thread may have been deleted while the wake was in flight; writing the batch now
    // would bring its directory back.
    if (!this.store.listIds().includes(thread)) return
    const state = wake.delivered ? "sent" : "undelivered"
    const sentAt = wake.delivered ? this.stamp().toISOString() : undefined
    const stored = wake.delivered ? { ...wake, via: "wake" as const } : wake
    this.saveBatch({ ...batch, state, wake: stored, ...(sentAt ? { sentAt } : {}) })
    // The agent may have written while the wake was in flight; that write acknowledges this send.
    if (wake.delivered && (this.writes.get(thread) ?? 0) !== writes) this.acknowledge(thread)
    this.changed(thread, { id: batchId, state })
  }

  // The sessions subscribed to a thread's answers, in the order they subscribed. "" is a
  // subscription that named none.
  listenersOf(thread: string): string[] {
    const sessions = [...this.listening.entries()]
      .map(([, l]) => l)
      .filter((l) => l.thread === thread)
      .map((l) => l.session)
    return [...new Set(sessions)]
  }

  // A subscription to a thread's answers began. Batches that were waiting for a listener go to
  // one now. `id` is the subscription's id, `session` the one it named (none: "").
  async listen(id: string, thread: string, session = ""): Promise<void> {
    // A hub asks again for one that went quiet; only a new one is news.
    if (!this.listening.get(id)) {
      this.note({ event: "subscribed", thread, subscription: id, session })
    }
    this.listening.set(id, { thread, session })
    this.changed(thread)
    for (const batch of this.store.readBatches(thread)) {
      if (batch.state === "undelivered" && !batch.nudge) await this.send(thread, batch.id)
    }
  }

  // A subscription ended. When it was the last one for its session, the batches routed to it that
  // the agent has not read go back to waiting, and are routed again to whoever else listens.
  async unlisten(
    id: string,
    why: "unsubscribed" | "listener_lost" = "unsubscribed",
  ): Promise<void> {
    const gone = this.listening.get(id)
    if (!gone) return
    this.note({ event: why, thread: gone.thread, subscription: id, session: gone.session })
    this.listening.delete(id)
    if (this.listenersOf(gone.thread).includes(gone.session)) return
    if (!this.store.has(gone.thread)) return
    for (const batch of this.store.readBatches(gone.thread)) {
      if (batch.nudge || batch.state !== "sent" || batch.listener !== gone.session) continue
      if (batch.pickedAt) continue
      if (batch.ackedAt) continue
      this.requeue(gone.thread, batch)
      await this.send(gone.thread, batch.id)
    }
    this.changed(gone.thread)
  }

  // What the `answers` subscription of `session` on `thread` is told after `cursor`. Batches
  // whose hold is over but which a timer has not routed yet are routed first.
  async answersAfter(
    thread: string,
    session: string,
    cursor: string | null,
    opts: { maxEvents?: number; maxAgeMs?: number } = {},
  ): Promise<AnswersRead> {
    this.page(thread)
    const due = this.holdCutoff()
    for (const batch of this.store.readBatches(thread)) {
      if (batch.nudge) continue
      const ready =
        (batch.state === "held" && batch.holdUntil <= due) || batch.state === "undelivered"
      if (ready && this.listenersOf(thread).length > 0) await this.send(thread, batch.id)
    }
    return readAnswers(this.store.readBatches(thread), {
      thread,
      listener: session,
      cursor,
      now: this.now(),
      ...opts,
    })
  }

  // The ids of the live answers subscriptions of a thread.
  listenerIds(thread: string): string[] {
    return [...this.listening.entries()].filter(([, l]) => l.thread === thread).map(([id]) => id)
  }

  // The agent read these batches with get_responses. A batch that had not been delivered counts as
  // delivered now: the agent has the answers.
  private pickup(thread: string, batchIds: Set<string>): void {
    for (const batch of this.store.readBatches(thread)) {
      if (!batchIds.has(batch.id) || batch.pickedAt) continue
      if (batch.state === "held" || batch.state === "undone") continue
      const pickedAt = this.stamp().toISOString()
      if (batch.state === "undelivered") {
        const wake = { delivered: true, via: "pickup" as const }
        this.saveBatch({ ...batch, state: "sent", wake, sentAt: pickedAt, pickedAt })
        this.changed(thread, { id: batch.id, state: "sent" })
      } else {
        const late = isUnread(batch, this.now())
        this.saveBatch({ ...batch, pickedAt })
        // The page says it was not read; that is over.
        if (late) this.changed(thread)
      }
    }
  }

  // The session holding a thread while its lease is fresh; undefined once it has lapsed.
  private freshHolder(page: Page): string | undefined {
    const holder = page.holder
    if (!holder || holder.until <= this.now().toISOString()) return undefined
    return holder.session
  }

  private async wakeSafely(owner: string, prompt: string): Promise<WakeResult> {
    try {
      return await this.wake(owner, prompt)
    } catch (error) {
      return { delivered: false, reason: (error as Error).message }
    }
  }

  // Re-resolves the owner to its root and stores it. A thread a subagent made before roots were
  // tracked moves to the main chat the next time it is woken, or when the hub starts. Re-reads the
  // page first, so a write made while the lookup was in flight is not lost.
  private async currentOwner(page: Page): Promise<string | null> {
    if (!page.owner) return null
    const root = await this.rootOf(page.owner)
    if (root !== page.owner) {
      const fresh = this.store.readPage(page.id)
      fresh.owner = root
      this.store.writePage(fresh)
      return root
    }
    return page.owner
  }

  // When the next hold or snooze ends, for a runtime whose timers can be lost (an alarm).
  nextDue(): number | undefined {
    const due = this.store.listIds().flatMap((id) => {
      const page = this.store.readPage(id)
      const shelf = page.archived?.tell ?? page.snoozed?.until
      const held = this.store.readBatches(id).filter((b) => b.state === "held" && !b.nudge)
      return [
        ...(shelf ? [Date.parse(shelf)] : []),
        ...held.map((b) => Date.parse(b.holdUntil) + this.graceMs),
      ]
    })
    return due.length ? Math.min(...due) : undefined
  }

  // Does what is due: ends holds and snoozes. Safe to run any number of times.
  async runDue(): Promise<void> {
    this.shelf.start()
    const cutoff = this.holdCutoff()
    for (const id of this.store.listIds()) {
      for (const batch of this.store.readBatches(id)) {
        if (batch.nudge || batch.state !== "held" || batch.holdUntil > cutoff) continue
        await this.send(id, batch.id)
      }
    }
  }

  // Sends an undelivered or unread batch again, now. Its items stay on the page. Any other batch
  // already sent is left as it is, so a repeated retry gets the same result.
  // Resolves once delivery was tried, so the caller's next read shows how it went. Refusals throw
  // at once.
  retry(batchId: string): Promise<void> {
    const batch = this.getBatch(batchId)
    if (!batch) throw notFound(`batch "${batchId}"`)
    if (isUnread(batch, this.now())) {
      return this.resend(batch)
    }
    if (batch.state === "sent") return Promise.resolve()
    if (batch.nudge) throw new HubError("a nudge is not retried; nudge again", 409)
    if (batch.state !== "undelivered") {
      throw new HubError(
        `batch "${batchId}" is ${batch.state}; only an undelivered batch can be retried`,
        409,
      )
    }
    return this.send(batch.thread, batchId)
  }

  // Routes a delivered batch afresh. It takes the next batch number, so a subscription that
  // already read past the old one is told again.
  private resend(batch: Batch): Promise<void> {
    const { listener: _listener, sentAt: _sentAt, ...rest } = batch
    const seq = Math.max(0, ...this.store.readBatches(batch.thread).map((b) => b.seq)) + 1
    this.saveBatch({ ...rest, seq, state: "held", wake: null })
    return this.send(batch.thread, batch.id)
  }

  getBatch(batchId: string): Batch | undefined {
    for (const id of this.store.listIds()) {
      const batch = this.store.readBatches(id).find((b) => b.id === batchId)
      if (batch) return batch
    }
    return undefined
  }

  private answeredKeys(page: Page): Set<string> {
    return answerKeys(liveEvents(this.placesOf(page), this.store.readEvents(page.id)))
  }

  // The responses the agent may read: a batch still in its hold is not visible, so an undo cannot
  // leave the agent with answers it was never meant to see. Reading records the pickup.
  // `pickup: false` reads without recording a pickup, so a cleanup read takes nothing from the agent.
  responses(opts: { thread?: string; since?: string; pickup?: boolean } = {}): {
    responses: Response[]
    cursor: string | null
  } {
    const ids = opts.thread ? [this.page(opts.thread).id] : this.store.listIds()
    const picked = new Map<string, Set<string>>()
    const found = ids
      .flatMap((id) => {
        const now = this.holdCutoff()
        const held = new Set(
          this.store
            .readBatches(id)
            .filter((b) => b.state === "held" && b.holdUntil > now)
            .map((b) => b.id),
        )
        return this.store
          .readEvents(id)
          .filter((e): e is Response => e.type === "response" && !held.has(e.batch))
      })
      .filter((r) => !opts.since || r.id > opts.since)
      .sort((a, b) => a.id.localeCompare(b.id))
    for (const r of found) {
      const set = picked.get(r.thread) ?? new Set<string>()
      set.add(r.batch)
      picked.set(r.thread, set)
    }
    if (opts.pickup !== false) {
      for (const [thread, batches] of picked) {
        this.pickup(thread, batches)
        this.settleAnswered(thread, new Set(found.map((r) => r.block)))
      }
    }
    const responses = found.map((r) =>
      r.decision === "approve" ? { ...r, current: this.stillDraft(r) } : r,
    )
    return { responses, cursor: found.at(-1)?.id ?? opts.since ?? null }
  }

  // Whether the block still holds the draft that was approved, or the approved text itself.
  private stillDraft(r: Response): boolean {
    // A block removed and added again is a new instance: earlier approvals are not its own.
    const ref = this.page(r.thread).blocks.find((block) => block.id === r.block)
    if (!ref || r.at < (ref.since ?? "")) return false
    const interactive = describeBlock(ref.id, this.readBlock(r.thread, ref.id), {
      internal: true,
    }).interactive
    return interactive?.type === "message" && covers(r, messageFingerprint(interactive))
  }

  // `sent=` is a claim about one approved text: refused unless the user approved exactly it.
  private requireApproval(id: string, block: Prepared): void {
    const message = block.interactive
    if (message?.type !== "message" || !message.sent) return
    const now = this.now().toISOString()
    const held = new Set(
      this.store
        .readBatches(id)
        .filter((b) => b.state === "held" && b.holdUntil > now)
        .map((b) => b.id),
    )
    const print = messageFingerprint(message)
    const events = liveEvents(this.page(id).blocks, this.store.readEvents(id))
    const approved = decisionsOn(events, block.block).some(
      (r) => r.approved === print && !held.has(r.batch),
    )
    if (!approved) {
      throw new HubError(
        `block "${block.block}" cannot be marked sent: the user has not approved this exact text and recipient. Write the approved message from get_responses, or leave out sent= and wait for approval.`,
      )
    }
  }

  // The agent has read these blocks' responses: each clearly answered question becomes a
  // Decision (hub/settle.ts). The question as asked is archived, and the send keeps its labels.
  // Not an agent write: it acknowledges nothing and leaves the page's age as it was.
  private settleAnswered(id: string, blocks: Set<string | null>): void {
    const now = this.holdCutoff()
    const held = new Set(
      this.store
        .readBatches(id)
        .filter((b) => b.state === "held" && b.holdUntil > now)
        .map((b) => b.id),
    )
    for (const { id: block } of this.page(id).blocks) {
      if (!blocks.has(block)) continue
      const page = this.page(id)
      const ref = page.blocks.find((b) => b.id === block) as BlockRef
      const events = liveEvents(this.placesOf(page), this.store.readEvents(id))
      const responses = events.filter((e): e is Response => e.type === "response")
      const source = this.readBlock(id, block)
      const { interactive } = describeBlock(block, source, { internal: true })
      const settlement = settleBlock({
        source,
        interactive,
        answers: matchingAnswers(responses.filter(isAnswer), block, interactive),
        responses,
        openComments: commentsOf(ref, events).some((t) => t.status !== "resolved"),
      })
      // A response still in its Undo window leaves the question open.
      const pending = responses.some((r) => r.block === block && held.has(r.batch))
      if (!settlement || pending) continue
      const { kind } = describeBlock(block, settlement.source, { internal: true })
      const at = this.stamp()
      this.store.writeArchive(id, {
        id: eventId(at),
        at: at.toISOString(),
        reason: "settled",
        blocks: [{ id: block, kind: ref.kind, mdx: source, comments: [] }],
      })
      const prepared = { block, kind, source: settlement.source }
      const was = { version: ref.version, mdx: source }
      this.place(page, prepared, undefined, at, page.revision ?? 0)
      this.store.writePage(page)
      const version = page.blocks.find((b) => b.id === block)?.version ?? was.version
      const now = { version, mdx: this.readBlock(id, block), at: at.toISOString() }
      const reads = carryRead(this.store.loadReads(id), block, was, now)
      if (reads) this.store.saveReads(id, reads)
      for (const batch of this.store.readBatches(id)) {
        if (!batch.responses.some((r) => settlement.shown.has(r.id))) continue
        this.saveBatch({
          ...batch,
          responses: batch.responses.map((r) => {
            const shown = settlement.shown.get(r.id)
            return shown ? { ...r, shown } : r
          }),
        })
      }
      this.changed(id, undefined, [block])
    }
  }

  // The reminder for a tool reply: answered pages this session holds, or owns while no one else
  // holds them, with no write since. "" when there is nothing new to say.
  upkeepReminder(session: string): string {
    const now = this.now().getTime()
    const found: Unupdated[] = []
    for (const id of this.store.listIds()) {
      try {
        const page = this.store.readPage(id)
        if (page.archived || page.state === "finished" || page.state === "blocked") continue
        if ((this.freshHolder(page) ?? page.owner) !== session) continue
        const since = unupdatedSince(this.store.readBatches(id), now)
        if (since) found.push({ id, since })
      } catch {
        // An unreadable page is already logged by list(); a reply must not fail for it.
      }
    }
    return this.reminders.next(session, found, now)
  }

  // Asks the agent of a stale thread for an update. It is woken the way answers wake it: the
  // subscribed listener hears an `answers` event of kind nudge, else the holder or owner session is
  // woken directly. A repeat with the same `clientId` returns the nudge already made; a second
  // nudge within the cooldown is refused (429). The result says what became of it.
  async nudge(id: string, clientId?: string, auto = false): Promise<NudgeView> {
    if (clientId !== undefined) {
      if (!isBatchId(clientId)) throw new HubError(`"${clientId}" is not a nudge id (a ULID)`)
      const known = this.getBatch(clientId)
      if (known) {
        if (known.thread !== id || !known.nudge) {
          throw new HubError(`"${clientId}" is not a nudge of ${id}`, 409)
        }
        return nudgeViewOf(known, this.nudgeCooldownMs, NO_LISTENER)
      }
    }
    const page = this.page(id)
    if (page.state === "finished") throw new HubError(`thread "${id}" is finished`, 409)
    if (this.nudging.has(id)) throw new HubError(`${id} is being nudged now; wait a moment`, 429)
    const last = this.nudgesFor(id).at(-1)
    const retryAt = last?.retryAt ? Date.parse(last.retryAt) : 0
    if (retryAt > this.now().getTime()) {
      throw new HubError(`${id} was nudged at ${last?.at}; wait until ${last?.retryAt}`, 429)
    }
    const stored = this.store.readEvents(id)
    const quiet = this.stoppedFor(page, stored)
    const stale =
      this.staleFor(page, stored, this.turnFor(page, liveEvents(this.placesOf(page), stored))) ??
      (quiet
        ? {
            since: quiet.at,
            minutes: Math.floor((this.now().getTime() - Date.parse(quiet.at)) / 60_000),
          }
        : null)
    if (!stale) throw new HubError(`${id} is not idle: the agent wrote to it recently`, 409)
    const at = this.stamp()
    const batchId = clientId ?? eventId(at)
    const seq = Math.max(0, ...this.store.readBatches(id).map((b) => b.seq)) + 1
    this.nudging.add(id)
    try {
      this.saveBatch({
        id: batchId,
        thread: id,
        seq,
        at: at.toISOString(),
        holdUntil: at.toISOString(),
        state: "held",
        items: 0,
        prompt: nudgeText(page.title, id, stale.minutes, auto),
        wake: null,
        responses: [],
        nudge: { idleMinutes: stale.minutes, ...(auto ? { auto: true as const } : {}) },
      })
      await this.send(id, batchId)
    } finally {
      this.nudging.delete(id)
    }
    const done = this.getBatch(batchId)
    if (!done) throw notFound(`nudge "${batchId}"`)
    return nudgeViewOf(done, this.nudgeCooldownMs, NO_LISTENER)
  }

  private tidyLook(id: string): TidyPage {
    const page = this.page(id)
    const events = this.store.readEvents(id)
    const batches = this.store.readBatches(id)
    const turn = this.turnFor(page, liveEvents(this.placesOf(page), events))
    const kind = displayStatus(page.state, turn).kind
    const failedSend = batches.some((b) => !b.nudge && b.state === "undelivered")
    return {
      page,
      batches,
      withAgent: kind === "agent",
      waitingOnUser:
        kind === "needs" || kind === "blocked" || failedSend || this.unanswered(id) > 0,
      lastAgentWrite: this.lastAgentWrite(page, events),
      unread: (() => {
        const counts = readCounts(this.pageText(page), this.store.loadReads(id))
        return !counts.opened || counts.fresh + counts.updated > 0
      })(),
    }
  }

  // True when the owner, and the holder if there is another, are both known to have ended.
  private async sessionsGone(page: Page): Promise<boolean> {
    const sessions = [...new Set([page.owner, page.holder?.session])].filter((s) => s != null)
    for (const session of sessions) {
      if ((await this.probe(session)).status !== "gone") return false
    }
    return sessions.length > 0
  }

  private nudgesFor(id: string): NudgeView[] {
    return nudgesOf(this.store.readBatches(id), this.nudgeCooldownMs, NO_LISTENER)
  }

  // The agent's newest write to a page: a block, a state change, a note or a resolution.
  private lastAgentWrite(page: Page, events: HubEvent[]): string {
    return [page.updatedAt, ...events.filter((e) => isAgentWrite(e)).map((e) => e.at)]
      .sort()
      .at(-1) as string
  }

  // Work on the page that may no longer be running: its session has ended, or the agent has written
  // nothing for the stale limit, or for the longest `expect` if that is longer.
  private stoppedFor(page: Page, events: HubEvent[]): Stopped | null {
    const work = page.blocks.filter((b) => b.kind === "WorkInProgress")
    if (work.length === 0 || page.archived || page.snoozed || page.state === "finished") return null
    const session = page.holder?.session ?? page.owner
    const last = this.lastAgentWrite(page, events)
    if (session && this.ended.has(session)) return { why: "ended", at: last }
    const expected = work.map((ref) => {
      const { tree } = describeBlock(ref.id, this.readBlock(page.id, ref.id), { internal: true })
      return (expectMinutes(expectOf(tree).expect) ?? 0) * 60_000
    })
    const limit = Math.max(this.staleMs, ...expected)
    return this.now().getTime() - Date.parse(last) >= limit ? { why: "quiet", at: last } : null
  }

  // Asks OpenCode whether the session behind the page's running work still exists.
  async checkSession(id: string): Promise<void> {
    const page = this.page(id)
    if (!page.blocks.some((b) => b.kind === "WorkInProgress")) return
    const session = page.holder?.session ?? page.owner
    if (!session || this.ended.has(session)) return
    if ((await this.probe(session)).status === "gone") this.ended.add(session)
  }

  private staleFor(page: Page, events: HubEvent[], turn: Turn): Stale | null {
    const lastAgentWrite = this.lastAgentWrite(page, events)
    return staleOf({
      state: page.state,
      archived: page.archived !== undefined || page.snoozed !== undefined,
      turn,
      lastAgentWrite,
      batches: this.store.readBatches(page.id),
      now: this.now().getTime(),
      thresholdMs: this.staleMs,
    })
  }

  view(id: string): ThreadView {
    const page = this.page(id)
    const stored = this.store.readEvents(id)
    // Only what still belongs to the page: responses and drafts on a removed block are archived.
    const events = liveEvents(this.placesOf(page), stored)
    return {
      thread: toThread(page),
      turn: this.turnFor(page, events),
      blocks: page.blocks.map((ref) => this.blockView(page, ref, events)),
      events,
      notes: notesOf(events),
      changes: pageChanges(this.pageText(page), this.store.loadReads(id)),
      archives: this.store.readArchives(id).map(summaryOf),
      undelivered: this.store
        .readBatches(id)
        .filter((b) => !b.nudge && (b.state === "undelivered" || isUnread(b, this.now())))
        .map((b) => b.id),
      sends: this.sendsOf(id),
      holder: page.holder ?? null,
      stale: this.staleFor(page, stored, this.turnFor(page, events)),
      stopped: this.stoppedFor(page, stored),
      nudges: this.nudgesFor(id),
      files: this.files?.list(id),
    }
  }

  // The view plus the owning session, which takes a question to OpenCode (cached).
  async pageView(id: string): Promise<PageResponse> {
    this.refreshFiles(this.page(id))
    const view = this.view(id)
    const { owner } = view.thread
    const session = owner ? ((await this.desk.session?.(owner)) ?? null) : null
    return { ...view, session, sizes: this.sizesOf(id, view.blocks) }
  }

  block(id: string, block: string): BlockView {
    const page = this.page(id)
    const ref = page.blocks.find((b) => b.id === block)
    if (!ref) throw notFound(`block "${block}" in ${id}`)
    return this.blockView(page, ref, this.store.readEvents(id))
  }

  assetPath(id: string, name: string): string | undefined {
    return ASSET_NAME.test(name) ? this.store.asset(id, name) : undefined
  }

  // Stores a picture the user attaches to a reply. Nothing is sent yet, so the page stays as it is.
  attachAsset(id: string, name: string, base64: string): string {
    this.page(id)
    return this.store.uploadAsset(id, name, base64)
  }

  // Stores a picture an agent uploads (put_asset). The returned name goes in <Image asset=>.
  putAsset(id: string, name: string, base64: string): string {
    const page = this.page(id)
    const asset = this.attachAsset(id, name, base64)
    if (this.shelf.agentWrote(page)) {
      this.store.writePage(page)
      this.changed(id)
    }
    return asset
  }

  protected page(id: string): Page {
    if (!isThreadId(id) || !this.store.has(id)) throw notFound(`thread "${id}"`)
    return this.store.readPage(id)
  }

  // Every agent write to a page goes through here (the MCP tools), so the Sent card hears of it.
  // True when the write acknowledged a send, which changes Home's pending-send count.
  private touch(page: Page): boolean {
    page.updatedAt = this.stamp().toISOString()
    this.shelf.agentWrote(page)
    this.store.writePage(page)
    return this.wroteAgent(page.id)
  }

  // The agent wrote to the page: every send it was woken for is acknowledged by this write.
  private wroteAgent(id: string): boolean {
    this.writes.set(id, (this.writes.get(id) ?? 0) + 1)
    const page = this.store.readPage(id)
    if (this.shelf.agentWrote(page)) this.store.writePage(page)
    return this.acknowledge(id)
  }

  private acknowledge(id: string): boolean {
    let acked = false
    for (const batch of this.store.readBatches(id)) {
      if (batch.state === "sent" && !batch.ackedAt && !batch.nudge) {
        this.saveBatch({ ...batch, ackedAt: this.stamp().toISOString() })
        acked = true
      }
    }
    return acked
  }

  // The Sent card's sends: every one the agent has not written after, and the newest one it has.
  private sendsOf(id: string): SentSend[] {
    const live = this.store.readBatches(id).filter((b) => b.state !== "undone" && !b.nudge)
    const newestAcked = live.filter((b) => b.ackedAt).at(-1)
    return live
      .filter((b) => !b.ackedAt || b.id === newestAcked?.id)
      .map((b) => ({
        ...unreadFields(unreadIn(b, this.now())),
        id: b.id,
        at: b.at,
        state: b.state,
        holdUntil: b.state === "held" ? b.holdUntil : null,
        sentAt: b.sentAt ?? null,
        ackedAt: b.ackedAt ?? null,
        noListener: b.state === "undelivered" && b.wake?.reason === NO_LISTENER,
        items: b.responses,
      }))
  }

  // `blocks` names the blocks that were added or changed; the viewer marks them.
  protected changed(
    id: string,
    batch?: Change["batch"],
    blocks?: string[],
    home = true,
    quiet = false,
    woke = false,
  ): void {
    for (const listener of this.listeners)
      listener({
        thread: id,
        home,
        batch,
        ...(quiet ? { quiet } : {}),
        ...(woke ? { woke } : {}),
        ...(blocks && blocks.length > 0 ? { blocks } : {}),
      })
  }

  private readBlock(id: string, block: string): string {
    return this.store.readBlock(id, block) ?? ""
  }

  private uniqueId(base: string): string {
    let id = base
    for (let n = 2; this.store.has(id); n++) id = `${base}-${n}`
    return id
  }

  private indexAfter(blocks: BlockRef[], after: string | null | undefined, self: string): number {
    if (after === undefined || after === null) return 0
    if (after === self) throw new HubError(`block "${self}" cannot go after itself`)
    const at = blocks.findIndex((b) => b.id === after)
    if (at < 0) throw notFound(`block "${after}" to place after`)
    return at + 1
  }

  // Checks one block and imports its images. Nothing on the page changes here.
  private prepareBlock(
    id: string,
    block: string,
    mdx: string,
    opts: { internal?: boolean; gone?: (key: string) => boolean } = {},
  ): Prepared {
    // An inline <Html> body is stored as an asset, so only the rewritten element is checked here.
    const inline = isBlockId(block)
      ? inlineHtml((body) => this.store.htmlAsset(id, body), mdx)
      : null
    let checked: CheckedBlock
    try {
      checked = checkBlock(block, inline ?? mdx, opts)
    } catch (error) {
      if (error instanceof BlockError || error instanceof WriteRefused) {
        throw new HubError(error.message)
      }
      throw error
    }
    const { source: text, settled } = checked
    if (!checked.described) {
      return { block, source: "", kind: "Decision", interactive: null, settled, warnings: [] }
    }
    let described = checked.described
    const source = this.importAssets(id, text, described)
    if (source !== text) described = describeBlock(block, source, opts)
    const soft = described.kind === "markdown" ? markdownWarning(block, source) : null
    return {
      block,
      source,
      kind: described.kind,
      interactive: described.interactive,
      settled,
      warnings: soft ? [soft] : [],
    }
  }

  // Puts a prepared block at its place. Same content keeps the block's comments; new content marks
  // it changed, so its earlier comments show as outdated. A block put on the page again is a new
  // instance: its responses start from now.
  // Returns true when the block is new or its content changed (the viewer marks it).
  private place(
    page: Page,
    block: Pick<Prepared, "block" | "kind" | "source">,
    after?: string | null,
    at: Date = this.stamp(),
    revision = 0,
    // The ref a reset took off, when it puts the same text back: its version stays.
    kept?: BlockRef,
  ): boolean {
    const existing = page.blocks.find((b) => b.id === block.block)
    const rest = page.blocks.filter((b) => b.id !== block.block)
    const { ref, edited } = nextRef(
      { id: block.block, kind: block.kind, source: block.source },
      existing && { ref: existing, source: this.readBlock(page.id, block.block) },
      at,
      revision,
      kept,
    )
    const index =
      block.block === "finished"
        ? rest.length
        : after === undefined
          ? existing
            ? page.blocks.indexOf(existing)
            : rest.length
          : this.indexAfter(rest, after, block.block)
    rest.splice(index, 0, ref)
    this.store.writeBlock(page.id, block.block, block.source)
    page.blocks = rest
    return !existing || edited
  }

  // Takes blocks off the page into a new archive entry, with their comments. Their files go too.
  private archive(page: Page, reason: ArchiveReason, at: Date, refs: BlockRef[]): void {
    const events = this.store.readEvents(page.id)
    const archive: Archive = {
      id: eventId(at),
      at: at.toISOString(),
      reason,
      blocks: refs.map((ref) => ({
        id: ref.id,
        kind: ref.kind,
        mdx: this.readBlock(page.id, ref.id),
        comments: archivedComments(ref, events),
      })),
    }
    this.store.writeArchive(page.id, archive)
    const gone = new Set(refs.map((r) => r.id))
    for (const id of gone) this.store.removeBlock(page.id, id)
    page.blocks = page.blocks.filter((b) => !gone.has(b.id))
  }

  private importAssets(id: string, mdx: string, described: Described): string {
    for (const name of described.assets) {
      if (!this.store.hasAsset(id, name)) {
        throw new HubError(`no uploaded image "${name}" in ${id}; upload it with put_asset first`)
      }
    }
    if (described.images.length === 0) return mdx
    let source = mdx
    for (const image of [...described.images].reverse()) {
      const name = this.store.importAsset(id, image.file)
      source = `${source.slice(0, image.start)}file="${name}"${source.slice(image.end)}`
    }
    return source
  }

  // The block's interactive part and steps; undefined when the page has no such block.
  private shapeOf(page: Page, block: string, events: HubEvent[]): BlockShape | undefined {
    if (isFileId(block)) {
      const ref = this.files?.refs(page.id).find((f) => f.id === block)
      if (!ref) return undefined
      const comments = new Set(commentsOf(ref, events).map((t) => t.id))
      return { interactive: null, steps: [], comments }
    }
    const mdx = this.store.readBlock(page.id, block)
    if (mdx === undefined) return undefined
    const { interactive, steps } = describeBlock(block, mdx, { internal: true })
    const ref = page.blocks.find((b) => b.id === block)
    const comments = new Set(ref ? commentsOf(ref, events).map((t) => t.id) : [])
    return { interactive, steps, comments }
  }

  private blockView(page: Page, ref: BlockRef, events: HubEvent[]): BlockView {
    return blockView(
      ref,
      this.readBlock(page.id, ref.id),
      liveEvents(this.placesOf(page), events),
      events,
    )
  }

  // Why a thread has its status and whether it would be nudged. Reads only.
  explain(id: string): Explanation {
    const page = this.page(id)
    const stored = this.store.readEvents(id)
    const events = liveEvents(this.placesOf(page), stored)
    const batches = this.store.readBatches(id)
    const sends = batches.filter((b) => !b.nudge)
    const { turn, why } = explainTurn(this.pendingBlocks(page, events), events, sends)
    return {
      state: page.state,
      shelf: page.archived ? "archived" : page.snoozed ? "snoozed" : null,
      status: displayStatus(page.state, turn).label,
      turn,
      why,
      open: this.openQuestions(page),
      stale: this.staleFor(page, stored, turn),
      auto: this.tidy.explain(id),
      blocks: page.blocks,
      events: stored,
      batches,
    }
  }

  private turnFor(page: Page, events: HubEvent[]): Turn {
    return turnOf(
      this.pendingBlocks(page, events),
      events,
      this.store.readBatches(page.id).filter((b) => !b.nudge),
    )
  }

  private pendingBlocks(page: Page, events: HubEvent[]): BlockRef[] {
    const answered = answerKeys(liveEvents(this.placesOf(page), events))
    return page.blocks.filter((b) => {
      const interactive = describeBlock(b.id, this.readBlock(page.id, b.id), {
        internal: true,
      }).interactive
      return pendingOf(b.id, interactive, answered) > 0
    })
  }

  // The first open question of the page, in page order: its Ask, the first unanswered question of a
  // group, or the ActionRequired's label. Null when nothing is open.
  private firstQuestion(id: string): string | null {
    const page = this.page(id)
    const answered = this.answeredKeys(page)
    for (const b of page.blocks) {
      const interactive = describeBlock(b.id, this.readBlock(id, b.id), {
        internal: true,
      }).interactive
      if (!interactive || pendingOf(b.id, interactive, answered) === 0) continue
      if (interactive.type === "asks") {
        const open = interactive.asks.find(
          (a) => !answered.has(answerKeyNow(b.id, a.id, interactive)),
        )
        if (open) return open.question
      } else {
        if (interactive.type === "message") return messageName(interactive)
        return interactive.type === "ask" ? interactive.question : interactive.label
      }
    }
    return null
  }

  // One key per question still open on the page, for Snooze to tell a new one by.
  private openQuestions(page: Page): string[] {
    const answered = this.answeredKeys(page)
    return page.blocks.flatMap((b) => {
      const { interactive } = describeBlock(b.id, this.readBlock(page.id, b.id), { internal: true })
      if (!interactive || pendingOf(b.id, interactive, answered) === 0) return []
      if (interactive.type !== "asks") return [b.id]
      return interactive.asks
        .filter((a) => !answered.has(answerKeyNow(b.id, a.id, interactive)))
        .map((a) => `${b.id}/${a.id}`)
    })
  }

  // What the user has open here, one entry per question or action. A reworded one gets a new key.
  // Every open question, action and message, in page order, with its words.
  waiting(id: string): { key: string; action: boolean; message?: boolean; text: string }[] {
    const page = this.page(id)
    const answered = this.answeredKeys(page)
    return page.blocks.flatMap((b) => {
      const { interactive } = describeBlock(b.id, this.readBlock(id, b.id), { internal: true })
      if (!interactive || pendingOf(b.id, interactive, answered) === 0) return []
      const action = interactive.type === "action"
      const items =
        interactive.type === "asks"
          ? interactive.asks.map((a) => ({ id: a.id, text: a.question }))
          : [
              {
                id: undefined,
                text:
                  interactive.type === "action"
                    ? interactive.label
                    : interactive.type === "message"
                      ? messageName(interactive)
                      : interactive.question,
              },
            ]
      return items.flatMap(({ id: q, text }) => {
        const key = answerKeyNow(b.id, q, interactive)
        if (interactive.type === "message") return [{ key, action, message: true, text }]
        return answered.has(key) ? [] : [{ key, action, text }]
      })
    })
  }

  // A word to the agent that carries no answers: the lease holder, else the owner.
  private async tellAgent(page: Page, text: string): Promise<void> {
    const session = this.freshHolder(page) ?? (await this.currentOwner(page))
    if (!session) return
    const result = await this.wakeSafely(session, text)
    if (!result.delivered) {
      this.note({ event: "not_delivered", thread: page.id, reason: "wake_failed" })
    }
  }

  // Needs you: one per unanswered Ask or ActionRequired, and one per unanswered question of a group.
  private unanswered(id: string): number {
    const page = this.page(id)
    const answered = this.answeredKeys(page)
    return page.blocks.reduce((count, b) => {
      const mdx = this.readBlock(id, b.id)
      const interactive = describeBlock(b.id, mdx, { internal: true }).interactive
      return count + pendingOf(b.id, interactive, answered)
    }, 0)
  }
}

// `source` is the live MDX (empty when nothing is left); `settled` the cut-out Decisions.
type Prepared = {
  block: string
  source: string
  kind: string
  interactive: Interactive | null
  settled: CutDecision[]
  warnings: string[]
}

// What an agent writes besides blocks; the user's own resolve is not one of them.
function isAgentWrite(e: HubEvent): boolean {
  if (e.type === "resolve") return e.by !== "user"
  return e.type === "notification" || e.type === "state" || e.type === "comment-reply"
}

// Throws the limit's message as a 400 when there is one.
function limited(problem: string | null): void {
  if (problem) throw new HubError(problem)
}

// A thread summary is one line within its limit. Empty clears it.
function summaryLimit(summary: string): void {
  limited(lengthProblem("summary", summary.trim(), LIMITS.summary, ADVICE.summary, true))
}

function summaryOf(archive: Archive): ArchiveSummary {
  return { id: archive.id, at: archive.at, reason: archive.reason, blocks: archive.blocks.length }
}

function toThread(page: Page): Thread {
  const { blocks: _blocks, revision: _revision, kept: _kept, ...thread } = page
  const { shownDecisions: _shown, ...rest } = thread
  return rest
}

function responseOf(thread: string, batch: string, at: Date, item: CheckedItem): Response {
  const base = {
    type: "response" as const,
    id: eventId(at),
    at: at.toISOString(),
    thread,
    batch,
    kind: item.kind,
  }
  const images = "images" in item && item.images?.length ? { images: item.images } : {}
  if (item.kind === "reply") return { ...base, block: null, text: item.text, ...images }
  if (item.kind === "done") return { ...base, block: item.block, fingerprint: item.fingerprint }
  if (item.kind === "leave") return { ...base, block: item.block, step: item.step }
  if (item.kind === "message")
    return {
      ...base,
      block: item.block,
      decision: item.decision,
      fingerprint: item.fingerprint,
      ...(item.text ? { text: item.text } : {}),
      ...(item.message
        ? { message: item.message, approved: item.approved, edited: item.edited }
        : {}),
    }
  if (item.kind === "comment")
    return {
      ...base,
      block: item.block,
      ...(item.file ? { file: item.file, ...(item.lines ? { lines: item.lines } : {}) } : {}),
      text: item.text,
      ...images,
      quote: item.quote,
      ...(item.anchor ? { anchor: item.anchor } : {}),
      ...(item.replyTo ? { replyTo: item.replyTo } : {}),
    }
  return {
    ...base,
    block: item.block,
    ...(item.question ? { question: item.question } : {}),
    choice: item.choice,
    ...(item.skipped ? { skipped: true } : {}),
    text: item.text,
    ...images,
    fingerprint: item.fingerprint,
  }
}

// A readable stand-in for a session id when OpenCode cannot name it: "ses_example".
function shortId(session: string): string {
  return session.slice(0, 12)
}

// Where a batch went, said in the wake prompt so the session knows why it was woken.
const routeLine = (name: "Subagent" | "Main" | "Fallback") =>
  guide("hints/wake").item("Routes", name)

// Adds the routing line under the prompt's first line.
function withRoute(prompt: string, line: string): string {
  const [first, ...rest] = prompt.split("\n")
  return [first, line, ...rest].join("\n")
}

// The wake prompt for one batch: every item in order, then where to read the rest.
const unreadFields = (left: number | null) =>
  left === null ? {} : left <= 0 ? { unread: true } : { unreadIn: left }

const reopens = (batch: Batch) => batch.responses.some((r) => r.reopened)

function batchPrompt(page: Page, batchId: string, items: CheckedItem[], reopened: boolean): string {
  const wake = guide("hints/wake")
  const pictures = items.some((i) => "images" in i && i.images?.length)
    ? [wake.section("Pictures", { thread: page.id })]
    : []
  const lines = [
    wake.section("Head", {
      count: items.length,
      responses: items.length === 1 ? "response" : "responses",
      title: page.title,
      thread: page.id,
      batch: batchId,
    }),
    ...(reopened ? [wake.section("Reopened")] : []),
    ...items.map((item, i) => `${i + 1}. ${item.line}`),
    ...pictures,
    wake.section("Read", { thread: page.id, batch: batchId }),
  ]
  return lines.join("\n")
}

// A comment on a file as the agent reads it: the file and lines in place of the block.
export function agentResponse<T extends Response | HubEvent>(event: T): T {
  if (event.type !== "response" || !event.file) return event
  const { block: _block, ...rest } = event
  return rest as T
}
