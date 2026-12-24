import type { BatchItem, BlockView, SentSend } from "@status-hub/contract"
import {
  displayStatus,
  isFileId,
  newBatchId,
  pendingSends,
  replied,
  type SentPhase,
  sentPhase,
} from "@status-hub/contract"
import {
  attentionItems,
  commentPlace,
  composerModel,
  createQueuePlace,
  initialSessions,
  keepRows,
  nextPending,
  nextWorkstream,
  readsFor,
  STALE_RECHECK_MS,
  shortcutFor,
  undeliveredBlocks,
  withAnswered,
  withOutgoing,
} from "@status-hub/core"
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
  Index,
  on,
  onCleanup,
  onMount,
  Show,
  useContext,
} from "solid-js"
import { mentioned } from "../shared/file-mentions.ts"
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
import { BlockFrame } from "./BlockFrame.tsx"
import { createChanges } from "./changes.ts"
import { ActivityDot } from "./components/ActivityDot.tsx"
import { ChangesPill } from "./components/ChangesPill.tsx"
import { FinishedCard } from "./components/FinishedCard.tsx"
import { FoldBody, FoldRow } from "./components/Fold.tsx"
import { jumpToBlock } from "./components/jump.ts"
import { NeedsYouSliver } from "./components/NeedsYouSliver.tsx"
import { NudgeButton } from "./components/NudgeButton.tsx"
import { PageBar } from "./components/PageBar.tsx"
import { ShelfButton, ShelfNote } from "./components/PageShelf.tsx"
import { RemovedLine } from "./components/RemovedLine.tsx"
import { SentCard, SentReceipt } from "./components/SentCard.tsx"
import { Snackbar } from "./components/Snackbar.tsx"
import { clock } from "./components/Updates.tsx"
import { Icon, Status, stateLabel } from "./components/ui.tsx"
import { WorkHead } from "./components/WorkInProgress.tsx"
import { Dock } from "./Dock.tsx"
import { InDesk } from "./desk/context.ts"
import { PageContext } from "./desk/PageContext.tsx"
import { goTo } from "./desk/route.ts"
import { sendAndNext } from "./desk/sendNext.ts"
import { dismissDropNotice, draftsFor, dropNotice, dropNoticeText, type Stored } from "./drafts.ts"
import { createFileAddress } from "./files/address.ts"
import { FileRows, FilesContext } from "./files/FileRows.tsx"
import { Reader } from "./files/Reader.tsx"
import { ReaderFoot } from "./files/ReaderFoot.tsx"
import { finishedAt } from "./finished.ts"
import { coalesce, connectLive } from "./live.ts"
import { createPageOpening } from "./loader/opening.ts"
import { PageLoader } from "./loader/PageLoader.tsx"
import { NativeComments } from "./NativeComments.tsx"
import { NativePage } from "./NativePage.tsx"
import { can, haptic, onNative, shellDrawsLoader, tell } from "./native.ts"
import { homeHref, pageHref, panelSession } from "./panel.ts"
import { storage } from "./platform.ts"
import { useCoarse } from "./pointer.ts"
import { revealElement, watchAnchors } from "./reveal.ts"
import { TopBar } from "./Shell.tsx"
import { createPageSender } from "./sends.ts"
import { foldSegments, REVEAL } from "./sent.ts"
import "./components/message.css"
import "./components/work.css"
import "./shelf.css"
import { enterPage, leavePage } from "./shelf.ts"
import { notify } from "./snackbar.ts"
import { createPageUi } from "./target.ts"
import { knownTitle } from "./titles.ts"
import { keyboardInset } from "./viewport.ts"

const ASSET = (id: string) => (name: string) =>
  `/api/workstreams/${encodeURIComponent(id)}/assets/${name}`

type Rejected = { items: { kind: string; block?: string }[]; errors: ItemError[] }

export function Page(props: { id: string }) {
  const opening = createPageOpening()
  // A read overtaken by a later one says nothing about the opening.
  let reads = 0
  // A failed first read is the loader's to show; a failed re-read keeps the page as it is.
  const [fetched, { refetch }] = createResource<View | undefined, string>(
    () => props.id,
    async (id, { value }) => {
      const read = ++reads
      if (!value) opening.begin()
      try {
        const view = await getWorkstream(id)
        if (read === reads) opening.arrived()
        return view
      } catch {
        if (!value && read === reads) opening.fail()
        return value
      }
    },
  )
  // A re-read keeps each unchanged block's object, so an open Ask or a focused row stays as it is.
  const view = createMemo<View | undefined>((prev) => {
    const next = fetched()
    if (!next) return undefined
    return { ...next, blocks: keepRows(prev?.blocks, next.blocks, (b) => b.id) }
  })
  const opened = props.id
  onMount(() => enterPage(opened))
  onCleanup(() => leavePage(opened))
  const drafts = draftsFor(props.id)
  const address = createFileAddress()
  const attached = () => view()?.files ?? []
  const files = { look: () => ({ files: attached(), base: "" }), open: address.open }
  // Files the text never names are listed at the end of the page.
  const otherFiles = createMemo(() => {
    const named = new Set<string>()
    for (const block of view()?.blocks ?? []) mentioned(block.tree, files.look(), named)
    return attached().filter((f) => !named.has(f.id))
  })
  const [stage, setStage] = createSignal<HTMLDivElement>()
  createEffect(() => {
    const { phase } = opening.state()
    if (shellDrawsLoader() && (phase === "failed" || phase === "offline")) {
      onNative(() => tell("page.failed"))
    }
  })
  const actions = pageActions(drafts)
  const [retrying, setRetrying] = createSignal(false)
  // Whether the page is open under the fold. Closed by default; a new send closes it again.
  const [open, setOpen] = createSignal(false)
  let composerBox: HTMLElement | undefined
  const inDesk = useContext(InDesk)
  // A native shell that draws the composer says so; the page's own bar then steps aside.
  const [shell, setShell] = createSignal(can("drafts"))
  // It may draw the comment box too.
  const [shellBox, setShellBox] = createSignal(can("comments"))
  onNative(() => {
    setShell(can("drafts"))
    setShellBox(can("comments"))
  })
  // What the hub refused of the shell's last send.
  const [refused, setRefused] = createSignal<Rejected | null>(null)
  // Commenting: the discussion open in the popover; a finger taps a block to start.
  const coarse = useCoarse()
  const ui = createPageUi()
  const keyboard = keyboardInset()
  // Home's list, for the next workstream that needs you (refetched when anything changes).
  const [home, { refetch: refetchHome }] = createResource(getHome)
  const next = createMemo(() => {
    const h = home()
    if (!h) return null
    const only = panelSession()
    const picked = only === null ? initialSessions(location.search, storage) : [only]
    return nextWorkstream(h.home, picked, props.id)
  })
  // Previous and next in the queue, keeping this page's place once it is answered.
  const place = createMemo(() => createQueuePlace(props.id))
  const around = createMemo(() => {
    const h = home()
    if (!h) return { previous: null, next: null }
    const only = panelSession()
    return place()(h.home, only === null ? initialSessions(location.search, storage) : [only])
  })
  // Blocks that arrived or changed while this page was open, for the arrival motion (1.2 s).
  const [arrivals, setArrivals] = createSignal<Record<string, "new" | "updated">>({})
  const versions = new Map<string, number>()
  // What changed since the user last read the page (changes.ts).
  const [listOpen, setListOpen] = createSignal(false)
  const changes = createChanges(
    props.id,
    () => view()?.changes,
    // A list, a thread or the phone's comment sheet hides the page.
    () => listOpen() || (coarse() && (!!ui.open() || !!drafts.state().compose)),
  )
  // Removed blocks share a line after the block they followed; null is the top of the page.
  const removedAfter = (id: string | null) => {
    const shown = new Set(view()?.blocks.map((b) => b.id))
    return Object.values(changes.marks()).filter((m) => {
      if (m.kind !== "removed") return false
      const after = m.after && shown.has(m.after) ? m.after : null
      return after === id
    })
  }
  // What is on its way, from this page's sender or the shell's.
  const [fromShell, setFromShell] = createSignal<{ outgoing: SentSend[]; gone: string[] }>({
    outgoing: [],
    gone: [],
  })
  let sentFrom = 0
  let sent: (() => void) | undefined
  const sender = createPageSender(
    drafts,
    () => view()?.workstream.title ?? "",
    () => {
      haptic("success")
      setOpen(false)
      void refetch()
      sent?.()
    },
  )
  if (inDesk) sent = sendAndNext(props.id, () => void sender.send())
  const sends = () => withOutgoing(view()?.sends ?? [], shell() ? fromShell() : sender.state())
  // The blocks with what is on its way counted as answered.
  const settled = createMemo(() => withAnswered(view()?.blocks ?? [], sends()))
  // What needs you here, in page order: the edge navigator (C18) reads this list.
  const attention = createMemo(() => {
    const v = view()
    if (!v || v.workstream.state === "finished") return []
    return attentionItems({
      blocks: settled(),
      drafts: drafts.state(),
      undelivered: undeliveredBlocks(v.undelivered, v.events),
    })
  })
  const dropped = () => dropNotice(props.id)
  // Blocks are split into runs: those that need you stay out of the fold, the rest fold.
  const needsYou = (block: BlockView) =>
    pendingCount(settled().find((b) => b.id === block.id) ?? block) > 0
  // A finished page is read only: nothing needs you, so every block folds under the Finished card.
  const isFinished = () => view()?.workstream.state === "finished"
  const segments = () =>
    foldSegments(
      view()?.blocks.filter((b) => b.id !== "finished") ?? [],
      // Running work stays in view too: it is what is new while you wait.
      (b) => !isFinished() && (needsYou(b) || !!b.work),
    )

  // True when every send that failed did so because no agent is subscribed to the workstream.
  const noListener = () => {
    const failed = sends().filter((s) => s.state === "undelivered")
    return failed.length > 0 && failed.every((s) => s.noListener)
  }

  // The Sent card's phase: hold, waiting or failed while a send is pending; receipt after the agent
  // has written; null when there is nothing to show.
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
  const sending = () => sender.state().sending
  // Steps through the pending comments, opening each where it is.
  let lastPending: string | null = null
  const showPending = () => {
    const comment = nextPending(drafts.state().comments, lastPending)
    if (!comment || drafts.state().compose) return
    lastPending = comment.id
    if (isFileId(comment.block)) {
      address.open(comment.block)
      ui.setOpen(commentPlace(comment, view()?.blocks ?? []))
      return
    }
    document.dispatchEvent(new window.CustomEvent(REVEAL, { detail: comment.block }))
    ui.setOpen(commentPlace(comment, view()?.blocks ?? []))
    document.getElementById(`block-${comment.block}`)?.scrollIntoView?.({ block: "start" })
  }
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

  // A first visit records what is shown. A finished page is read at once: it shows no marks.
  createEffect(
    on(view, (v) => {
      if (v) changes.open(v.changes, v.workstream.state === "finished")
    }),
  )
  createEffect(
    on(view, (v) => {
      if (!v) return
      const fresh: Record<string, "new" | "updated"> = {}
      const loading = versions.size === 0
      for (const b of v.blocks) {
        const before = versions.get(b.id)
        if (before === undefined) {
          if (!loading) fresh[b.id] = "new"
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
      if (shortcutFor(e) !== "workstream" || !target || address.file()) return
      e.preventDefault()
      goTo(pageHref(target.id))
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

  // # links and footnotes open the section they point into, on arrival too.
  onMount(() => onCleanup(watchAnchors()))
  let arrived = false
  createEffect(
    on(view, (v) => {
      if (!v || arrived) return
      arrived = true
      queueMicrotask(() => revealElement(location.hash.slice(1)))
    }),
  )

  // A notice when drafts were dropped. A send that was not delivered shows on the Sent card instead.
  createEffect(
    on(dropped, (count) => {
      if (count === 0) return
      notify({ text: dropNoticeText(count) })
      dismissDropNotice(props.id)
    }),
  )

  // Each rejected item names its position in the batch; the block it came from shows the message.
  const problems = createMemo(() => {
    const r: Rejected | null = shell() ? refused() : sender.state().rejected
    const shown = new Set(view()?.blocks.map((b) => b.id) ?? [])
    const blocks: Record<string, string> = {}
    const general: string[] = []
    for (const e of r?.errors ?? []) {
      const item = r?.items[e.index]
      if (item?.block && shown.has(item.block)) blocks[item.block] ??= e.error
      else general.push(e.error)
    }
    return { blocks, general }
  })

  // Drafts on a block that is no longer on the page, or on an Ask that has changed since the draft
  // was made, are dropped, with a one-time notice.
  createEffect(
    on(view, (v) => {
      if (!v) return
      drafts.dropOrphans([...v.blocks, ...(v.files ?? [])].map((b) => b.id))
      drafts.dropStale(v.blocks)
    }),
  )

  const send = () => {
    sentFrom = window.scrollY
    return sender.send()
  }
  // Everything is back: where you were, too.
  const undone = () => {
    void refetch()
    setTimeout(() => window.scrollTo?.(0, sentFrom))
  }
  const undo = async (send: string) => {
    await sender.undo(send)
    undone()
  }
  // Sends every undelivered send again. Their items stay on the page.
  const retry = async () => {
    if (sends().some((s) => s.unsent)) return sender.flush()
    setRetrying(true)
    await sender.redeliver(
      sends()
        .filter((s) => s.state === "undelivered")
        .map((s) => s.id),
    )
    setRetrying(false)
    void refetch()
  }

  // The bottom bar's one primary action (bar.ts): what is still open here, what is staged, and
  // whether another workstream needs you decide it.
  const openHere = () =>
    attention().filter((i) => i.kind === "question" || i.kind === "action" || i.kind === "message")
      .length
  const model = createMemo(() =>
    composerModel({
      open: openHere(),
      counts: drafts.counts(),
      finished: view()?.workstream.state === "finished",
      failed: pendingPhase() === "failed" || sends().some((s) => s.unsent),
      sent: replied(sends()) && !sends().some((s) => s.unsent),
      next: next(),
      clear: attention().length === 0,
    }),
  )
  const answerFirst = () => {
    const first = attention().find(
      (i) => i.kind === "question" || i.kind === "action" || i.kind === "message",
    )
    if (first) jumpToBlock(first.block, first.question)
  }

  return (
    <>
      <Show when={!shellDrawsLoader()}>
        <PageLoader
          id={props.id}
          title={knownTitle(props.id)}
          stage={stage()}
          opening={opening.state()}
          onRetry={() => {
            opening.retry()
            void refetch()
          }}
        />
      </Show>
      {/* The panel has one session to show, and its bar holds the full view instead. */}
      <Show when={panelSession() === null}>
        <ActivityDot entries={() => home()?.home ?? []} />
      </Show>
      <Show
        when={view()}
        fallback={
          <>
            <TopBar back column />
            <div class="page-single">
              <div class="page-column min-w-0">
                <Show when={knownTitle(props.id)}>
                  {(title) => (
                    <h1 class="mt-3.5 font-serif text-title font-medium tracking-tight text-foreground">
                      {title()}
                    </h1>
                  )}
                </Show>
                <div ref={setStage} class="mt-3.5" />
              </div>
            </div>
          </>
        }
      >
        {(v) => {
          const display = () => {
            const phase = pendingPhase()
            const sent = !finished() && (phase === "hold" || phase === "waiting")
            const turn = v().turn
            const mine = sent && !sends().some((s) => s.unsent)
            return displayStatus(
              v().workstream.state,
              mine && turn.turn === "you"
                ? { turn: "agent", since: sends().at(-1)?.at ?? null }
                : turn,
            )
          }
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
          const removedLine = (after: string | null) => (
            <Show when={!finished() && removedAfter(after).length > 0}>
              <RemovedLine
                workstream={props.id}
                marks={removedAfter(after)}
                assetUrl={ASSET(props.id)}
                onUnread={(ids) => changes.markUnread(...ids)}
              />
            </Show>
          )
          // Neighbouring WorkInProgress blocks are one list: the run a block is in, or null.
          const workRun = (block: BlockView) => {
            if (!block.work) return null
            const all = v().blocks
            const at = all.findIndex((b) => b.id === block.id)
            let from = at
            let to = at
            while (all[from - 1]?.work) from--
            while (all[to + 1]?.work) to++
            return { first: at === from, last: at === to, blocks: all.slice(from, to + 1) }
          }
          const frame = (block: BlockView) => (
            <>
              <Show when={workRun(block)?.first && workRun(block)}>
                {(run) => (
                  <div>
                    <WorkHead
                      workstream={v().workstream}
                      titles={run().blocks.map(workTitle)}
                      stopped={v().stopped}
                      nudge={v().nudges.at(-1) ?? null}
                      onNudged={() => void refetch()}
                    />
                  </div>
                )}
              </Show>
              <div
                data-work={block.work ? "joined" : undefined}
                data-work-last={workRun(block)?.last ? "" : undefined}
                class="empty:hidden"
              >
                <BlockFrame
                  workstream={props.id}
                  block={block}
                  assetUrl={ASSET(props.id)}
                  actions={actions}
                  drafts={drafts}
                  ui={ui}
                  coarse={coarse()}
                  shellBox={shellBox()}
                  error={problems().blocks[block.id]}
                  mark={finished() || block.work ? undefined : changes.marks()[block.id]}
                  readOnly={finished() || !!block.work}
                  stopped={!!v().stopped}
                  arrival={arrivals()[block.id]}
                  onUnread={() => changes.markUnread(block.id)}
                />
              </div>
              {removedLine(block.id)}
            </>
          )
          return (
            <>
              <PageBar
                session={v().session}
                around={around()}
                menu={<ShelfButton workstream={v().workstream} reread={() => void refetch()} />}
              >
                <Show when={!finished()}>
                  <span class="shrink-0">
                    <Status display={display()} time={sinceTime()} compact />
                  </span>
                </Show>
                <Show when={!finished() && changes.newPage()}>
                  <span class="hidden h-6 shrink-0 items-center rounded-pill bg-agent px-2.5 text-caption font-semibold text-agent-foreground sm:inline-flex">
                    New page
                  </span>
                </Show>
              </PageBar>
              <div class="page-single pb-6" classList={{ "opening-in": opening.state().shown }}>
                <div class="page-column min-w-0">
                  <h1 class="mt-3.5 font-serif text-title font-medium tracking-tight text-foreground">
                    {v().workstream.title}
                  </h1>
                  <ShelfNote workstream={v().workstream} reread={() => void refetch()} />
                  <Show when={v().workstream.summary && !finished()}>
                    <p class="mt-2.5 font-serif text-lede text-muted-foreground">
                      {v().workstream.summary}
                    </p>
                  </Show>
                  <Show when={!finished() && (v().stale || v().undelivered.length > 0)}>
                    <div class="mt-3 flex flex-wrap items-center gap-2.5">
                      <Show when={!v().stopped && v().stale}>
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
                  <Show when={!finished() && v().archives.at(-1)}>
                    {(archive) => <EarlierVersion id={props.id} archive={archive()} />}
                  </Show>
                  <FilesContext.Provider value={files}>
                    <div class="mt-8 flex flex-col gap-8">
                      <Show when={!finished() && pendingPhase()}>
                        {(p) => (
                          <SentCard
                            sends={sends()}
                            blocks={v().blocks}
                            phase={p()}
                            busy={retrying()}
                            onRetry={() => (shell() ? tell("sent.retry") : void retry())}
                            onEdit={(send) =>
                              shell() ? tell("sent.undo", { send }) : void undo(send)
                            }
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
                      {removedLine(null)}
                      {/* By position: a re-read makes new runs, and the blocks must stay. */}
                      <Index each={segments()}>
                        {(run) => (
                          <Show
                            when={run().fold && foldable()}
                            fallback={<For each={run().blocks}>{(block) => frame(block)}</For>}
                          >
                            <div class="flex flex-col">
                              <FoldRow
                                open={open()}
                                count={run().blocks.length}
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
                                  <For each={run().blocks}>{(block) => frame(block)}</For>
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
                      </Index>
                      <Show when={finished() && segments().length === 0 && v().archives.at(-1)}>
                        {(archive) => <EarlierVersion id={props.id} archive={archive()} />}
                      </Show>
                    </div>
                    <Show when={otherFiles().length > 0}>
                      <section class="mt-8">
                        <h2 class="text-ui font-semibold text-foreground">Other files</h2>
                        <FileRows files={otherFiles()} />
                      </section>
                    </Show>
                  </FilesContext.Provider>
                  {/* With the shell's comment box open, the dock's fade would cover the piece. */}
                  <div
                    class="dock mt-6 pt-10 pb-5"
                    classList={{ invisible: shellBox() && !!drafts.state().compose }}
                  >
                    {/* An unsent one is the Sent card's to say. */}
                    <Show when={!finished() && !sender.state().unsent && sender.state().error}>
                      <p class="mb-2 text-small text-destructive">{sender.state().error}</p>
                    </Show>
                    <Show when={!finished() && problems().general.length > 0}>
                      <p class="mb-2 text-small text-destructive">
                        {problems().general.join("; ")}
                      </p>
                    </Show>
                    <Show
                      when={sender.state().rejected && Object.keys(problems().blocks).length > 0}
                    >
                      <p class="mb-2 text-small text-destructive">
                        Nothing was sent. Fix the marked items; your drafts are kept.
                      </p>
                    </Show>
                    <Show when={!finished()}>
                      <ChangesPill
                        changes={changes}
                        blocks={v().blocks}
                        open={listOpen()}
                        onOpen={setListOpen}
                        hidden={keyboard() > 0 || (coarse() && !!drafts.state().compose)}
                      />
                    </Show>
                    <div class="dock-box relative" ref={(el) => (composerBox = el)}>
                      <Show
                        when={!shell()}
                        fallback={
                          <NativePage
                            drafts={drafts}
                            finished={v().workstream.state === "finished"}
                            open={openHere()}
                            clear={attention().length === 0}
                            next={next()}
                            sends={sends()}
                            covered={!shellBox() && !!drafts.state().compose}
                            onAnswer={answerFirst}
                            onComments={showPending}
                            onSent={(c) => {
                              if (c.outgoing) {
                                setFromShell({ outgoing: c.outgoing, gone: c.gone ?? [] })
                              }
                              setOpen(false)
                              void refetch()
                            }}
                            onRejected={setRefused}
                          />
                        }
                      >
                        {/* A finger's comment box has the screen and the keyboard. */}
                        <Dock
                          hidden={coarse() && !!drafts.state().compose}
                          drafts={drafts}
                          sending={sending()}
                          model={model()}
                          next={next()}
                          clear={attention().length === 0}
                          finished={v().workstream.state === "finished"}
                          onAnswer={answerFirst}
                          onSend={() => void send()}
                          onPending={showPending}
                        />
                      </Show>
                    </div>
                    <Snackbar
                      anchor={() => (address.file() ? undefined : composerBox)}
                      here={props.id}
                      sends={!shell()}
                      onUndone={undone}
                    />
                  </div>
                </div>
              </div>
              <Show when={shellBox()}>
                <NativeComments drafts={drafts} ui={ui} />
              </Show>
              <Show when={address.file()}>
                {(file) => (
                  <FilesContext.Provider value={files}>
                    <Reader
                      workstream={props.id}
                      file={file()}
                      files={attached()}
                      stamp={fetched()}
                      actions={actions}
                      drafts={drafts}
                      ui={ui}
                      coarse={coarse()}
                      shellBox={shellBox()}
                      finished={finished()}
                      onClose={address.close}
                      onRead={() => void refetch()}
                      foot={
                        <Show when={!shell() && !finished()}>
                          <ReaderFoot
                            drafts={drafts}
                            sending={sending()}
                            error={sender.state().error}
                            onPending={showPending}
                            onSend={() => void send()}
                          />
                        </Show>
                      }
                    />
                  </FilesContext.Provider>
                )}
              </Show>
              <Show when={inDesk}>
                <PageContext
                  id={props.id}
                  session={v().session}
                  items={attention()}
                  changes={changes}
                  entries={home()?.home ?? []}
                />
              </Show>
              <NeedsYouSliver
                items={attention()}
                finished={finished()}
                covered={keyboard() > 0 || !!drafts.state().compose || !!ui.open()}
              />
            </>
          )
        }}
      </Show>
    </>
  )
}

const workTitle = (block: BlockView) =>
  block.tree.children
    ?.find((c) => c.name === "WorkInProgress")
    ?.attributes?.find((a) => a.name === "title")?.value ?? ""

// The link to the page's last archived version. On a finished page it sits inside the fold.
function EarlierVersion(props: { id: string; archive: { id: string; blocks: number } }) {
  return (
    <a
      href={pageHref(props.id, `archive=${props.archive.id}`)}
      class="mt-1 inline-flex min-h-11 items-center gap-1 text-caption text-muted-foreground no-underline hover:text-foreground"
    >
      Earlier version ({props.archive.blocks} blocks) ›
    </a>
  )
}
