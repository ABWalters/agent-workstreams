// One workstream page. Everything you do here is a draft until the composer's one Send, which posts
// a single batch. A rejected batch keeps the drafts and marks each bad item at its block. A sent one
// shows the Sent card at the top of the content: the page folds under it until the agent writes, then
// the card becomes a receipt line and the blocks unfold. A Finished page folds the same way.
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
} from "solid-js"
import { displayStatus } from "../hub/turn.ts"
import { newBatchId } from "../shared/batch-id.ts"
import { pendingSends, type SentPhase, sentPhase } from "../shared/sent.ts"
import type { BatchItem, BlockView } from "../shared/types.ts"
import { pageActions, pendingCount } from "./actions.ts"
import {
  BatchRejected,
  getHome,
  getWorkstream,
  type ItemError,
  postBatch,
  retryBatch,
  SendUnanswered,
  undoBatch,
  type View,
} from "./api.ts"
import { uploadsBlocked } from "./attachments.ts"
import { attentionItems, shortcutFor, undeliveredBlocks } from "./attention.ts"
import { BlockFrame } from "./BlockFrame.tsx"
import { barState } from "./bar.ts"
import { ActivityDot } from "./components/ActivityDot.tsx"
import { FinishedCard } from "./components/FinishedCard.tsx"
import { FoldBody, FoldRow } from "./components/Fold.tsx"
import { jumpToBlock } from "./components/jump.ts"
import { NeedsYouSliver } from "./components/NeedsYouSliver.tsx"
import { NudgeButton } from "./components/NudgeButton.tsx"
import { SentCard, SentReceipt } from "./components/SentCard.tsx"
import { Snackbar } from "./components/Snackbar.tsx"
import { ActionBar, CommentSheet, ThreadSheet } from "./components/TouchComment.tsx"
import { clock } from "./components/Updates.tsx"
import { Icon, Status, stateLabel } from "./components/ui.tsx"
import { Dock } from "./Dock.tsx"
import { dismissDropNotice, draftsFor, dropNotice, dropNoticeText, type Stored } from "./drafts.ts"
import { finishedAt } from "./finished.ts"
import { coalesce, connectLive, readsFor } from "./live.ts"
import { haptic } from "./native.ts"
import { nextHref, nextWorkstream } from "./next.ts"
import { STALE_RECHECK_MS } from "./nudge.ts"
import { useCoarse } from "./pointer.ts"
import { keepRows } from "./rows.ts"
import { TopBar } from "./Shell.tsx"
import { seenFor, type Unseen, useUnseen } from "./seen.ts"
import { foldSegments, REVEAL } from "./sent.ts"
import { browserStorage, initialSessions } from "./sessionFilter.ts"
import { notify } from "./snackbar.ts"
import { createPageUi, watchTarget } from "./target.ts"
import { keyboardInset } from "./viewport.ts"

const ASSET = (id: string) => (name: string) =>
  `/api/workstreams/${encodeURIComponent(id)}/assets/${name}`

type Rejected = { items: BatchItem[]; errors: ItemError[] }

export function Page(props: { id: string }) {
  const [fetched, { refetch }] = createResource(() => props.id, getWorkstream)
  // A re-read keeps each unchanged block's object, so an open Ask or a focused row stays as it is.
  const view = createMemo<View | undefined>((prev) => {
    const next = fetched()
    if (!next) return undefined
    return { ...next, blocks: keepRows(prev?.blocks, next.blocks, (b) => b.id) }
  })
  const drafts = draftsFor(props.id)
  // The batch id of a send whose answer was lost, with the items it was made from. Sending the same
  // items again reuses the id, so the hub returns the batch it already stored.
  let pending: { id: string; key: string } | null = null
  const [sending, setSending] = createSignal(false)
  // The Review step of an Asks group posts through the same send as the composer.
  const actions = pageActions(drafts, { run: () => void send(), busy: sending })
  const [rejected, setRejected] = createSignal<Rejected | null>(null)
  const [failure, setFailure] = createSignal<string | null>(null)
  const [retrying, setRetrying] = createSignal(false)
  // Whether the page is open under the fold. Closed by default; a new send closes it again.
  const [open, setOpen] = createSignal(false)
  let composerBox: HTMLElement | undefined
  // Touch commenting: tap a block to select it; the action bar and the sheets act on it.
  const coarse = useCoarse()
  const ui = createPageUi()
  const keyboard = keyboardInset()
  // Home's list, for the next workstream that needs you (refetched when anything changes).
  const [home, { refetch: refetchHome }] = createResource(getHome)
  const next = createMemo(() => {
    const h = home()
    if (!h) return null
    return nextWorkstream(h.home, initialSessions(location.search, browserStorage()), props.id)
  })
  const seen = seenFor(props.id)
  // Blocks that arrived or changed while this page was open, for the arrival motion (1.2 s).
  const [arrivals, setArrivals] = createSignal<Record<string, "new" | "updated">>({})
  const versions = new Map<string, number>()
  // The marks: unseen blocks by id. Reads the shared seen-state, so clearing one updates the page.
  const marks = createMemo(() => {
    const v = view()
    const byId: Record<string, Unseen> = {}
    if (v) for (const u of seen.unseen(v.blocks)) byId[u.id] = u
    return byId
  })
  const unseen = useUnseen(props.id, () => view()?.blocks ?? [])
  // What needs you here, in page order: the edge navigator (C18) reads this list.
  const attention = createMemo(() => {
    const v = view()
    if (!v || v.workstream.state === "finished") return []
    return attentionItems({
      blocks: v.blocks,
      drafts: drafts.state(),
      unseen: unseen(),
      undelivered: undeliveredBlocks(v.undelivered, v.events),
    })
  })
  const dropped = () => dropNotice(props.id)
  // Blocks are split into runs: those that need you stay out of the fold, the rest fold.
  const needsYou = (block: BlockView) => pendingCount(block) > 0
  // A finished page is read only: nothing needs you, so every block folds under the Finished card.
  const isFinished = () => view()?.workstream.state === "finished"
  const segments = () =>
    foldSegments(
      view()?.blocks.filter((b) => b.id !== "finished") ?? [],
      (b) => !isFinished() && needsYou(b),
    )

  // True when every send that failed did so because no agent is subscribed to the workstream.
  const noListener = () => {
    const failed = sends().filter((s) => s.state === "undelivered")
    return failed.length > 0 && failed.every((s) => s.noListener)
  }

  // The Sent card's phase: hold, waiting or failed while a send is pending; receipt after the agent
  // has written; null when there is nothing to show.
  const sends = () => view()?.sends ?? []
  const phase = (): SentPhase | null => sentPhase(sends())
  const pendingPhase = (): Exclude<SentPhase, "receipt"> | null => {
    const p = phase()
    return p === "receipt" ? null : p
  }
  // The page folds under the Sent card while a send is held or waiting (not while one failed: its
  // items are shown, and the agent never got them), and under a Finished card.
  const foldable = () => {
    const p = pendingPhase()
    return p === "hold" || p === "waiting" || view()?.workstream.state === "finished"
  }
  // Undo needs the drafts each send took. They are kept in storage, so a reload keeps them.
  const takenKey = () => `status-hub:taken:${props.id}`
  // The map is also kept in memory, so Undo still works when storage is blocked or full.
  let memory: { key: string; map: Record<string, Stored> } | null = null
  const loadTaken = (): Record<string, Stored> => {
    if (memory?.key === takenKey()) return { ...memory.map }
    try {
      return JSON.parse(localStorage.getItem(takenKey()) ?? "{}") as Record<string, Stored>
    } catch {
      return {}
    }
  }
  const saveTaken = (map: Record<string, Stored>) => {
    memory = { key: takenKey(), map }
    try {
      if (Object.keys(map).length === 0) localStorage.removeItem(takenKey())
      else localStorage.setItem(takenKey(), JSON.stringify(map))
    } catch {}
  }
  // Only a held send can be undone; the rest are forgotten.
  const pruneTaken = () => {
    // Before the page has loaded there are no sends to compare with: keep the record until it has.
    if (!view()) return
    const held = new Set(
      sends()
        .filter((s) => s.state === "held")
        .map((s) => s.id),
    )
    const map = loadTaken()
    const kept = Object.fromEntries(Object.entries(map).filter(([id]) => held.has(id)))
    if (Object.keys(kept).length !== Object.keys(map).length) saveTaken(kept)
  }
  createEffect(() => {
    if (!coarse()) return
    const stop = watchTarget(ui)
    onCleanup(stop)
  })
  // A closed comment box lets go of its quote's highlight.
  createEffect(() => {
    if (!drafts.state().compose) ui.setQuoteRange(null)
  })
  // Opens the fold when the navigator, or anything else, asks to show a block under it.
  onMount(() => {
    const reveal = () => setOpen(true)
    document.addEventListener(REVEAL, reveal)
    onCleanup(() => document.removeEventListener(REVEAL, reveal))
  })

  // A first visit records what is shown and marks nothing.
  createEffect(
    on(view, (v) => {
      if (v) seen.init(v.blocks)
    }),
  )
  // Opening a finished page clears its change marks: the Finished card is the one thing it says.
  createEffect(
    on(view, (v) => {
      if (v?.workstream.state === "finished" && seen.unseen(v.blocks).length > 0) {
        seen.markSeen(v.blocks)
      }
    }),
  )
  createEffect(
    on(view, (v) => {
      if (!v) return
      const fresh: Record<string, "new" | "updated"> = {}
      for (const b of v.blocks) {
        const before = versions.get(b.id)
        if (before === undefined) {
          if (versions.size > 0) fresh[b.id] = "new"
        } else if (b.version > before) fresh[b.id] = "updated"
        versions.set(b.id, b.version)
      }
      if (Object.keys(fresh).length === 0) return
      setArrivals(fresh)
      setTimeout(() => setArrivals({}), 1200)
    }),
  )

  onMount(() => {
    // Writes re-read this page only for its own workstream, and Home only when Home may change.
    // A lost connection re-reads both. One read per frame at most, however many events arrive.
    const readView = coalesce(() => void refetch())
    const readHome = coalesce(() => void refetchHome())
    const off = connectLive({
      change: (change) => {
        const reads = readsFor(change, props.id)
        if (reads.view) readView()
        if (reads.home) readHome()
      },
      resync: () => {
        readView()
        readHome()
      },
    })
    // Shift+N (or ]) goes to the next workstream that needs you.
    const key = (e: KeyboardEvent) => {
      const target = next()
      if (shortcutFor(e) !== "workstream" || !target) return
      e.preventDefault()
      location.assign(nextHref(target))
    }
    document.addEventListener("keydown", key)
    // Time passing makes a quiet workstream stale with no write to say so: read again now and then.
    const tick = setInterval(() => void refetch(), STALE_RECHECK_MS)
    onCleanup(() => {
      off()
      clearInterval(tick)
      document.removeEventListener("keydown", key)
    })
  })

  // A notice when drafts were dropped. A send that was not delivered shows on the Sent card instead.
  createEffect(
    on(dropped, (count) => {
      if (count === 0) return
      notify({ text: dropNoticeText(count), ms: 6000, actions: [] })
      dismissDropNotice(props.id)
    }),
  )

  // Each rejected item names its position in the batch; the block it came from shows the message.
  const problems = createMemo(() => {
    const r = rejected()
    const shown = new Set(view()?.blocks.map((b) => b.id) ?? [])
    const blocks: Record<string, string> = {}
    const general: string[] = []
    for (const e of r?.errors ?? []) {
      const item = r?.items[e.index]
      if (item && item.kind !== "reply" && shown.has(item.block)) blocks[item.block] ??= e.error
      else general.push(e.error)
    }
    return { blocks, general }
  })

  // Drafts on a block that is no longer on the page, or on an Ask that has changed since the draft
  // was made, are dropped, with a one-time notice.
  createEffect(
    on(view, (v) => {
      if (!v) return
      drafts.dropOrphans(v.blocks.map((b) => b.id))
      drafts.dropStale(v.blocks)
    }),
  )

  // Keeps the undo record only for sends still held, after every change of the page.
  createEffect(on(view, () => pruneTaken()))

  const send = async () => {
    const items = drafts.items()
    if (items.length === 0 || sending() || uploadsBlocked(props.id)) return
    setSending(true)
    setRejected(null)
    setFailure(null)
    const saved = drafts.snapshot()
    const key = JSON.stringify(items)
    const id = pending?.key === key ? pending.id : newBatchId()
    pending = { id, key }
    try {
      const batch = await postBatch(props.id, items, id)
      pending = null
      haptic("success")
      drafts.clearSent()
      saveTaken({ ...loadTaken(), [batch.batch]: saved })
      setOpen(false)
      void refetch()
    } catch (error) {
      // Only a send with no answer keeps its id. A rejected or refused one is made again.
      if (!(error instanceof SendUnanswered)) pending = null
      if (error instanceof BatchRejected) setRejected({ items, errors: error.items })
      else setFailure((error as Error).message)
    } finally {
      setSending(false)
    }
  }

  const undo = async (send: string) => {
    // Read the snapshot first: the change the DELETE causes can prune it before the answer arrives.
    const saved = loadTaken()[send]
    try {
      await undoBatch(send)
      const map = loadTaken()
      if (saved) drafts.restore(saved)
      delete map[send]
      saveTaken(map)
      void refetch()
    } catch (error) {
      setFailure((error as Error).message)
    }
  }

  // Sends every undelivered send again. Their items stay on the page.
  const retry = async () => {
    setRetrying(true)
    setFailure(null)
    try {
      for (const s of sends()) if (s.state === "undelivered") await retryBatch(s.id)
    } catch (error) {
      setFailure((error as Error).message)
    } finally {
      setRetrying(false)
      void refetch()
    }
  }

  // The bottom bar's one primary action (bar.ts): what is still open here, what is staged, and
  // whether another workstream needs you decide it.
  const openHere = () =>
    attention().filter((i) => i.kind === "question" || i.kind === "action").length
  const bar = createMemo(() =>
    barState({
      open: openHere(),
      counts: drafts.counts(),
      finished: view()?.workstream.state === "finished",
      failed: pendingPhase() === "failed",
      hasNext: next() !== null,
    }),
  )
  const answerFirst = () => {
    const first = attention().find((i) => i.kind === "question" || i.kind === "action")
    if (first) jumpToBlock(first.block, first.question)
  }

  return (
    <>
      <TopBar back />
      <ActivityDot entries={() => home()?.home ?? []} />
      <Show
        when={view()}
        fallback={<p class="px-8 py-6 text-small text-muted-foreground">Loading…</p>}
      >
        {(v) => {
          const display = () => displayStatus(v().workstream.state, v().turn)
          const sinceTime = () => {
            const since = display().since
            return since ? clock(since) : undefined
          }
          const finished = () => v().workstream.state === "finished"
          const receipt = () => sends().find((s) => s.ackedAt)
          const foldWhen = () => {
            const first = pendingSends(sends())[0]
            const at = first ? (first.sentAt ?? first.at) : v().workstream.updatedAt
            return clock(at)
          }
          const frame = (block: BlockView) => (
            <BlockFrame
              workstream={props.id}
              block={block}
              assetUrl={ASSET(props.id)}
              actions={actions}
              drafts={drafts}
              ui={ui}
              coarse={coarse()}
              error={problems().blocks[block.id]}
              mark={finished() ? undefined : marks()[block.id]}
              readOnly={finished()}
              arrival={arrivals()[block.id]}
              onSeen={() => seen.markSeen(v().blocks, [block.id])}
            />
          )
          return (
            <>
              <div class="page-single pb-6">
                <div class="page-column min-w-0">
                  <a
                    href="/"
                    class="hidden min-h-11 items-center gap-1 text-ui font-medium text-muted-foreground no-underline sm:inline-flex"
                  >
                    <Icon name="back" /> All workstreams
                  </a>
                  <h1 class="mt-3.5 font-serif text-title font-medium tracking-tight text-foreground">
                    {v().workstream.title}
                  </h1>
                  <Show when={!finished()}>
                    <div class="mt-3 flex flex-wrap items-center gap-2.5">
                      <Status display={display()} time={sinceTime()} />
                      <Show when={v().stale}>
                        {(stale) => (
                          <NudgeButton
                            workstream={props.id}
                            stale={stale()}
                            nudge={v().nudges.at(-1) ?? null}
                          />
                        )}
                      </Show>
                      <Show when={v().undelivered.length > 0}>
                        <span class="text-small text-muted-foreground">
                          {noListener()
                            ? "No agent is listening. Your items are kept here and arrive when one subscribes."
                            : "Not delivered: no session to wake. Your items are kept here."}
                        </span>
                      </Show>
                    </div>
                  </Show>
                  <Show when={v().workstream.summary && !finished()}>
                    <p class="mt-2.5 font-serif text-lede text-muted-foreground">
                      {v().workstream.summary}
                    </p>
                  </Show>
                  <Show when={!finished() && v().archives.at(-1)}>
                    {(archive) => <EarlierVersion id={props.id} archive={archive()} />}
                  </Show>
                  <div class="mt-8 flex flex-col gap-8">
                    <Show when={!finished() && pendingPhase()}>
                      {(p) => (
                        <SentCard
                          sends={sends()}
                          blocks={v().blocks}
                          phase={p()}
                          busy={retrying()}
                          onUndo={(send) => void undo(send)}
                          onRetry={() => void retry()}
                          onHoldEnd={() => void refetch()}
                        />
                      )}
                    </Show>
                    <Show when={!finished() && phase() === "receipt" && receipt()}>
                      {(send) => <SentReceipt send={send()} />}
                    </Show>
                    <Show when={finished()}>
                      <FinishedCard
                        id={props.id}
                        summary={v().workstream.summary}
                        createdAt={v().workstream.createdAt}
                        at={finishedAt(v().workstream, v().events)}
                      />
                    </Show>
                    <For each={segments()}>
                      {(run) => (
                        <Show
                          when={run.fold && foldable()}
                          fallback={<For each={run.blocks}>{(block) => frame(block)}</For>}
                        >
                          <div class="flex flex-col">
                            <FoldRow
                              open={open()}
                              count={run.blocks.length}
                              label={
                                !finished() && pendingPhase()
                                  ? "the page as you sent it"
                                  : "the page"
                              }
                              when={finished() ? undefined : foldWhen()}
                              onToggle={() => setOpen(!open())}
                            />
                            <FoldBody open={open()}>
                              <div class="flex flex-col gap-8">
                                <For each={run.blocks}>{(block) => frame(block)}</For>
                                <Show when={finished() && v().archives.at(-1)}>
                                  {(archive) => (
                                    <EarlierVersion id={props.id} archive={archive()} />
                                  )}
                                </Show>
                              </div>
                            </FoldBody>
                          </div>
                        </Show>
                      )}
                    </For>
                    <Show when={finished() && segments().length === 0 && v().archives.at(-1)}>
                      {(archive) => <EarlierVersion id={props.id} archive={archive()} />}
                    </Show>
                  </div>
                  <div class="dock mt-6 pt-10 pb-5">
                    <Show when={!finished() && failure()}>
                      <p class="mb-2 text-small text-destructive">{failure()}</p>
                    </Show>
                    <Show when={!finished() && problems().general.length > 0}>
                      <p class="mb-2 text-small text-destructive">
                        {problems().general.join("; ")}
                      </p>
                    </Show>
                    <Show when={rejected() && Object.keys(problems().blocks).length > 0}>
                      <p class="mb-2 text-small text-destructive">
                        Nothing was sent. Fix the marked items; your drafts are kept.
                      </p>
                    </Show>
                    <div class="relative" ref={(el) => (composerBox = el)}>
                      <Dock
                        drafts={drafts}
                        sending={sending()}
                        state={bar()}
                        next={next()}
                        clear={attention().length === 0}
                        finished={v().workstream.state === "finished"}
                        open={openHere()}
                        onAnswer={answerFirst}
                        onSend={() => void send()}
                        onPending={coarse() ? () => ui.openThread("all") : undefined}
                      />
                    </div>
                    <Snackbar anchor={() => composerBox} />
                  </div>
                </div>
              </div>
              <Show when={coarse() && ui.target()}>
                {(target) => <ActionBar target={target()} drafts={drafts} ui={ui} />}
              </Show>
              <Show when={coarse() && drafts.state().compose}>
                <CommentSheet drafts={drafts} />
              </Show>
              <Show when={ui.thread()}>
                {(scope) => (
                  <ThreadSheet
                    scope={scope()}
                    blocks={v().blocks}
                    drafts={drafts}
                    onClose={() => ui.openThread(null)}
                  />
                )}
              </Show>
              <NeedsYouSliver
                items={attention()}
                finished={finished()}
                covered={keyboard() > 0 || !!drafts.state().compose || !!ui.thread()}
              />
            </>
          )
        }}
      </Show>
    </>
  )
}

// The link to the page's last archived version. On a finished page it sits inside the fold.
function EarlierVersion(props: { id: string; archive: { id: string; blocks: number } }) {
  return (
    <a
      href={`/w/${encodeURIComponent(props.id)}?archive=${props.archive.id}`}
      class="mt-1 inline-flex min-h-11 items-center gap-1 text-caption text-muted-foreground no-underline hover:text-foreground"
    >
      Earlier version ({props.archive.blocks} blocks) ›
    </a>
  )
}
