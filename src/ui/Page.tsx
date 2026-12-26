import type { BatchItem, BlockView, SentSend } from "@threadwrangler/contract"
import {
  isFileId,
  newBatchId,
  onlyNoListener,
  onlyUnread,
  pendingSends,
  replied,
  type SentPhase,
  sentPhase,
} from "@threadwrangler/contract"
import {
  commentPlace,
  composerModel,
  createQueue,
  FILTER_KEY,
  finishedAt,
  foldSegments,
  nextPending,
  nextThread,
  pageHead,
  pendingCount,
  planView,
  readsFor,
  searchWith,
  sessionNames,
  shortcutFor,
  unmentioned,
  workTitle,
} from "@threadwrangler/core"
// One thread page. Everything you do here is a draft until the composer's one Send, which posts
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
import { pageActions } from "./actions.ts"
import {
  BatchRejected,
  getHome,
  postBatch,
  retryBatch,
  SendUnanswered,
  undoBatch,
  type View,
} from "./api.ts"
import { assetUrl } from "./assets.ts"
import { uploadsBlocked } from "./attachments.ts"
import { BlockFrame } from "./BlockFrame.tsx"
import { createChanges } from "./changes.ts"
import { ActivityDot } from "./components/ActivityDot.tsx"
import { ChangesPill } from "./components/ChangesPill.tsx"
import { FilterStrip } from "./components/FilterStrip.tsx"
import { FinishedCard } from "./components/FinishedCard.tsx"
import { FoldBody, FoldRow } from "./components/Fold.tsx"
import { jumpToBlock } from "./components/jump.ts"
import { NeedsYouSliver } from "./components/NeedsYouSliver.tsx"
import { NudgeButton } from "./components/NudgeButton.tsx"
import { PageBar } from "./components/PageBar.tsx"
import { ShelfButton } from "./components/PageShelf.tsx"
import { PictureSizesContext } from "./components/picture-sizes.ts"
import { RemovedLine } from "./components/RemovedLine.tsx"
import { SentCard, SentReceipt } from "./components/SentCard.tsx"
import { Snackbar } from "./components/Snackbar.tsx"
import { clock } from "./components/Updates.tsx"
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
import { chosenSessions, filterChanged } from "./filter.ts"
import { coalesce } from "./live.ts"
import { PageLoader } from "./loader/PageLoader.tsx"
import { NativeComments } from "./NativeComments.tsx"
import { NativePage } from "./NativePage.tsx"
import { can, haptic, onNative, shellDrawsLoader, tell } from "./native.ts"
import { Goal, PlanList } from "./Plan.tsx"
import { createWebPage } from "./pageController.ts"
import { homeHref, pageHref, panelSession } from "./panel.ts"
import { storage, tabStorage } from "./platform.ts"
import { useCoarse } from "./pointer.ts"
import { revealElement, watchAnchors } from "./reveal.ts"
import { TopBar } from "./Shell.tsx"
import { StatusSay } from "./StatusSay.tsx"
import { REVEAL } from "./sent.ts"
import "./components/message.css"
import "./components/work.css"
import "./shelf.css"
import { enterPage, leavePage } from "./shelf.ts"
import { notify } from "./snackbar.ts"
import { createPageUi } from "./target.ts"
import { knownTitle } from "./titles.ts"
import { keyboardInset } from "./viewport.ts"

export function Page(props: { id: string }) {
  const opened = props.id
  onMount(() => enterPage(opened))
  onCleanup(() => leavePage(opened))
  // A native shell that draws the composer says so; the page's own bar then steps aside.
  const [shell, setShell] = createSignal(can("drafts"))
  // It may draw the comment box too.
  const [shellBox, setShellBox] = createSignal(can("comments"))
  onNative(() => {
    setShell(can("drafts"))
    setShellBox(can("comments"))
  })
  const drafts = draftsFor(props.id)
  // Home's list, for the next thread that needs you (refetched when anything changes).
  const [home, { refetch: refetchHome }] = createResource(getHome)
  const readHome = coalesce(() => void refetchHome())
  // The core's controller reads the page and keeps it current; a change that moves Home, or a
  // dropped connection, reads Home again.
  let sentFrom = 0
  let sent: (() => void) | undefined
  const controller = createWebPage(
    props.id,
    drafts,
    (change) => {
      if (change === "resync" || readsFor(change, props.id).home) readHome()
    },
    shell,
    () => {
      haptic("success")
      setOpen(false)
      void refetch()
      sent?.()
    },
  )
  const { page, opening } = controller
  const view = createMemo(() => (controller.snapshot().view ?? undefined) as View | undefined)
  const refetch = () => page.refresh()
  const address = createFileAddress()
  // The controller reads the file the address names, and marks it read when the reader leaves it.
  createEffect(() => {
    const id = address.file()
    if (id) page.openFile(id)
    else page.closeFile()
  })
  const attached = () => view()?.files ?? []
  const files = { look: () => ({ files: attached(), base: "" }), open: address.open }
  // Files the text never names are listed at the end of the page.
  const otherFiles = createMemo(() => unmentioned(view()?.blocks ?? [], attached()))
  const [stage, setStage] = createSignal<HTMLDivElement>()
  createEffect(() => {
    const { phase } = opening()
    if (shellDrawsLoader() && (phase === "failed" || phase === "offline")) {
      onNative(() => tell("page.failed"))
    }
  })
  const actions = pageActions(drafts)
  // Whether the page is open under the fold. Closed by default; a new send closes it again.
  const [open, setOpen] = createSignal(false)
  let composerBox: HTMLElement | undefined
  const inDesk = useContext(InDesk)
  // Commenting: the discussion open in the popover; a finger taps a block to start.
  const coarse = useCoarse()
  const ui = createPageUi(
    page,
    createMemo(() => controller.snapshot().open),
  )
  const keyboard = keyboardInset()
  const next = createMemo(() => {
    const h = home()
    if (!h) return null
    const only = panelSession()
    const picked = only === null ? chosenSessions() : [only]
    return nextThread([...h.home, ...(h.away ?? [])], picked, props.id)
  })
  // Previous and next in the queue. A page is a load of its own, so the walk is kept in the tab.
  const queue = createQueue(tabStorage)
  const around = createMemo(() => {
    const h = home()
    if (!h) return { previous: null, next: null }
    const only = panelSession()
    const picked = only === null ? chosenSessions() : [only]
    return queue.around(props.id, [...h.home, ...(h.away ?? [])], picked)
  })
  // Said on the page while it narrows the queue; the panel and the desk's list say their own.
  const filtered = () => {
    const picked = inDesk || panelSession() !== null ? [] : chosenSessions()
    return picked.length > 0 ? sessionNames(picked, home()?.sessions ?? []) : ""
  }
  const showAll = () => {
    storage.set(FILTER_KEY, "[]")
    history.replaceState(
      history.state,
      "",
      `${location.pathname}${searchWith(location.search, [])}${location.hash}`,
    )
    filterChanged()
  }
  // Blocks that arrived or changed while this page was open, for the arrival motion (1.2 s).
  const [arrivals, setArrivals] = createSignal<Record<string, "new" | "updated">>({})
  const versions = new Map<string, number>()
  // What changed since the user last read the page (changes.ts).
  const [listOpen, setListOpen] = createSignal(false)
  const changes = createChanges(
    page.changes,
    // A list, a comment or the phone's comment sheet hides the page.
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
  if (inDesk) sent = sendAndNext(props.id, () => void page.send())
  // What is on its way, the blocks with that counted as answered, and what needs you here in page
  // order (the edge navigator, C18): all the controller's.
  const sends = createMemo(() => controller.snapshot().sends)
  const settled = createMemo(() => controller.snapshot().blocks)
  const attention = createMemo(() => controller.snapshot().attention)
  const dropped = () => dropNotice(props.id)
  // Blocks are split into runs: those that need you stay out of the fold, the rest fold.
  const needsYou = (block: BlockView) =>
    pendingCount(settled().find((b) => b.id === block.id) ?? block) > 0
  // A finished page is read only: nothing needs you, so every block folds under the Finished card.
  const isFinished = () => view()?.thread.state === "finished"
  const segments = () =>
    foldSegments(
      view()?.blocks.filter((b) => b.id !== "finished") ?? [],
      // Running work stays in view too: it is what is new while you wait.
      (b) => !isFinished() && (needsYou(b) || !!b.work),
    )

  const noListener = () => onlyNoListener(sends())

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
    return p === "hold" || p === "waiting" || view()?.thread.state === "finished"
  }
  const sending = createMemo(() => controller.snapshot().sending)
  const sendError = createMemo(() => controller.snapshot().error)
  const unsent = createMemo(() => controller.snapshot().unsent)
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
    // Shift+N (or ]) goes to the next thread that needs you.
    const key = (e: KeyboardEvent) => {
      const target = next()
      if (shortcutFor(e) !== "thread" || !target || address.file()) return
      e.preventDefault()
      goTo(pageHref(target.id))
    }
    document.addEventListener("keydown", key)
    onCleanup(() => document.removeEventListener("keydown", key))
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

  const problems = createMemo(() => controller.snapshot().problems)
  // The page's own send was refused; a shell says its own.
  const refusedNow = () => !shell() && Object.keys(problems().blocks).length > 0

  const send = () => {
    sentFrom = window.scrollY
    return page.send()
  }
  // Everything is back: where you were, too.
  const undone = () => {
    void refetch()
    setTimeout(() => window.scrollTo?.(0, sentFrom))
  }
  const undo = async (send: string) => {
    await page.undo(send)
    undone()
  }
  // Sends every undelivered send again. Their items stay on the page.
  const retry = async () => {
    await page.retry()
    void refetch()
  }

  // The bottom bar's one primary action (bar.ts): what is still open here, what is staged, and
  // whether another thread needs you decide it.
  const openHere = () =>
    attention().filter((i) => i.kind === "question" || i.kind === "action" || i.kind === "message")
      .length
  const model = createMemo(() =>
    composerModel({
      open: openHere(),
      counts: drafts.counts(),
      finished: view()?.thread.state === "finished",
      failed: (pendingPhase() === "failed" && !noListener()) || sends().some((s) => s.unsent),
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
          opening={opening()}
          onRetry={page.retryOpening}
        />
      </Show>
      {/* The panel has one session to show, and its bar holds the full view instead. */}
      <Show when={panelSession() === null}>
        <ActivityDot entries={() => home()?.home ?? []} />
      </Show>
      <PictureSizesContext.Provider value={() => view()?.sizes}>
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
            const head = () => pageHead(v(), sends())
            const finished = () => v().thread.state === "finished"
            const receipt = () => sends().find((s) => s.ackedAt)
            const foldWhen = () => {
              const first = pendingSends(sends())[0]
              const at = first ? (first.sentAt ?? first.at) : v().thread.updatedAt
              return clock(at)
            }
            const removedLine = (after: string | null) => (
              <Show when={!finished() && removedAfter(after).length > 0}>
                <RemovedLine
                  thread={props.id}
                  marks={removedAfter(after)}
                  assetUrl={assetUrl(props.id)}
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
                        thread={v().thread}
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
                    thread={props.id}
                    block={block}
                    assetUrl={assetUrl(props.id)}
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
                  head={head()}
                  around={around()}
                  menu={
                    <ShelfButton thread={v().thread} head={head()} reread={() => void refetch()} />
                  }
                />
                <FilterStrip
                  names={filtered()}
                  alone={!!home() && !around().previous && !around().next}
                  onClear={showAll}
                />
                <div class="page-single pb-6" classList={{ "opening-in": opening().shown }}>
                  <div class="page-column min-w-0">
                    <h1 class="mt-3.5 font-serif text-title font-medium tracking-tight text-foreground">
                      {v().thread.title}
                    </h1>
                    <Show when={!finished()}>
                      <Goal goal={v().thread.goal} />
                    </Show>
                    <Show when={!finished() && !pendingPhase()}>
                      <StatusSay thread={v().thread} note={v().notes[0]} stale={v().stale} />
                    </Show>
                    <Show when={!finished() && (v().stale || v().undelivered.length > 0)}>
                      <div class="mt-3 flex flex-wrap items-center gap-2.5">
                        <Show when={!v().stopped && v().stale}>
                          {(stale) => (
                            <NudgeButton
                              thread={props.id}
                              stale={stale()}
                              nudge={v().nudges.at(-1) ?? null}
                            />
                          )}
                        </Show>
                        <Show when={v().undelivered.length > 0}>
                          <span class="text-small text-muted-foreground">
                            {onlyUnread(sends())
                              ? "No agent has read your items yet. They are kept here."
                              : noListener()
                                ? "No agent is listening. Your items are kept here and arrive when one subscribes."
                                : "Not delivered: no session to wake. Your items are kept here."}
                          </span>
                        </Show>
                      </div>
                    </Show>
                    <Show when={!finished()}>
                      <PlanList thread={v().thread} turn={v().turn} stale={v().stale} />
                    </Show>
                    <FilesContext.Provider value={files}>
                      <div class="mt-4 flex flex-col gap-8">
                        <Show when={pendingPhase()}>
                          {(p) => (
                            <SentCard
                              sends={sends()}
                              blocks={v().blocks}
                              phase={p()}
                              retry={controller.snapshot().retry}
                              error={controller.snapshot().error}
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
                            summary={v().thread.summary}
                            plan={planView(v().thread, { stale: null, needs: false })}
                            createdAt={v().thread.createdAt}
                            at={finishedAt(v().thread, v().events)}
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
                                  </div>
                                </FoldBody>
                              </div>
                            </Show>
                          )}
                        </Index>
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
                      <Show when={!unsent() && sendError()}>
                        <p class="mb-2 text-small text-destructive">{sendError()}</p>
                      </Show>
                      <Show when={problems().general.length > 0}>
                        <p class="mb-2 text-small text-destructive">
                          {problems().general.join("; ")}
                        </p>
                      </Show>
                      <Show when={refusedNow()}>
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
                              thread={props.id}
                              page={page}
                              command={controller.command}
                              next={next()}
                              covered={!shellBox() && !!drafts.state().compose}
                              onAnswer={answerFirst}
                              onComments={showPending}
                              onSent={(c) => {
                                if (c.outgoing) {
                                  controller.fromShell({
                                    outgoing: c.outgoing,
                                    gone: c.gone ?? [],
                                  })
                                }
                                setOpen(false)
                              }}
                              onRejected={(rejected) => controller.fromShell({ rejected })}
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
                            finished={v().thread.state === "finished"}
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
                        thread={props.id}
                        file={file()}
                        files={attached()}
                        open={controller.snapshot().file}
                        actions={actions}
                        drafts={drafts}
                        ui={ui}
                        coarse={coarse()}
                        shellBox={shellBox()}
                        finished={finished()}
                        onClose={address.close}
                        foot={
                          <Show when={!shell() && !finished()}>
                            <ReaderFoot
                              drafts={drafts}
                              sending={sending()}
                              error={sendError()}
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
      </PictureSizesContext.Provider>
    </>
  )
}
