// One block on the page, with its comment layer: the gutter "+" on hover, a text selection that
// offers Comment or Quote in reply, the box that Comment or "+" opens, pending comments as drafts,
// the sent thread, and the block's own rejection message after a failed send. A block of several
// pieces (parts.ts) takes comments piece by piece, and shows each under its piece.

import type { BlockView } from "@status-hub/contract"
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { partKey, partWord } from "../shared/anchor.ts"
import type { Actions } from "./actions.ts"
import type { Mark } from "./changes.ts"
import { ChangeMark, ComparedWith } from "./components/ChangeMark.tsx"
import { ComposeBox, PendingComment, SentThread } from "./components/Comments.tsx"
import { ReadOnlyBlock } from "./components/ReadOnlyBlock.tsx"
import type { SectionState } from "./components/Section.tsx"
import { BlockChips } from "./components/TouchComment.tsx"
import { Icon } from "./components/ui.tsx"
import type { Drafts } from "./drafts.ts"
import { foldsFor } from "./folds.ts"
import { type Part, partsOf } from "./parts.ts"
import { markQuote, quoteInReply } from "./quote.ts"
import { Blocks } from "./render/Tree.tsx"
import { changedSince, holds, type Section, sectionsOf } from "./sections.ts"
import { REVEAL } from "./sent.ts"
import { isTap, OWN_TAP, type PageUi, partAt } from "./target.ts"
import { treeDiff } from "./tree-diff.ts"

type Selected = { quote: string; anchor?: string; range: Range; x: number; y: number }

const MENU_HALF_WIDTH = 120
const FOLD_LEVEL = "status-hub:fold-level"

export function BlockFrame(props: {
  workstream: string
  block: BlockView
  assetUrl: (name: string) => string
  actions: Actions
  drafts: Drafts
  // The page's touch state, and whether the primary pointer is a finger.
  ui: PageUi
  coarse: boolean
  error?: string
  // The change mark, when this block is new or updated since the user last read it.
  mark?: Mark
  // Set for a block that arrived or changed while the page is open: plays the arrival motion.
  arrival?: "new" | "updated"
  onUnread?: () => void
  // A finished page is read only: no gutter "+", no selection menu, no line comments. Comments that
  // exist stay readable.
  readOnly?: boolean
  // The page says this block's work may have stopped.
  stopped?: boolean
}) {
  let content!: HTMLDivElement
  let menu: HTMLDivElement | undefined
  let root!: HTMLDivElement
  const [diffOpen, setDiffOpen] = createSignal(false)
  const before = () => (diffOpen() ? props.mark?.before : undefined)
  const diff = createMemo(() => {
    const old = before()
    return old ? treeDiff(old.tree, props.block.tree) : null
  })
  // The changes shown inside the block, or null when they are not (closed, or shown apart).
  const inline = () => {
    const d = diff()
    return d && !d.heavy ? d.tree : null
  }
  const apart = () => (inline() ? undefined : before())
  const [selected, setSelected] = createSignal<Selected | null>(null)
  const [quoted, setQuoted] = createSignal<Range | null>(null)
  const compose = () => props.drafts.state().compose
  const open = () => compose()?.block === props.block.id
  const pending = () => props.drafts.commentsFor(props.block.id)
  // The code and diff lines that already have a comment: a draft, or a thread still open.
  const commented = () =>
    new Set([
      ...pending().flatMap((c) => (c.anchor ? [c.anchor] : [])),
      ...props.block.threads.flatMap((t) =>
        t.anchor && t.status !== "resolved" ? [t.anchor] : [],
      ),
      ...(compose()?.block === props.block.id && compose()?.anchor
        ? [compose()?.anchor as string]
        : []),
    ])
  const stale = (at: string) => props.block.changed !== null && at < props.block.changed

  const parts = createMemo(() => partsOf(inline() ?? props.block.tree))
  const keys = createMemo(() => new Set([...parts().values()].map((p) => partKey(p.anchor))))
  // Where a comment shows: under its piece, or (null) under the block, which also takes the ones
  // whose piece is gone or may no longer be the same after a change.
  const place = (anchor: string | undefined, old = false) => {
    const key = partKey(anchor)
    return !old && key && keys().has(key) ? key : null
  }

  const sections = createMemo(() => sectionsOf(props.block.tree, props.block))
  const folds = foldsFor(props.workstream)
  const foldId = (s: Section) => `${props.block.id}/${s.key}`
  const all = () => [...sections().byHeading.values()]
  const fold = (list: Section[], close: boolean) =>
    folds.set(
      list.map((s) => ({ id: foldId(s), hashes: s.hashes })),
      close,
    )
  const sectionState = (s: Section): SectionState => {
    const stored = s.foldable ? folds.get(foldId(s)) : undefined
    const inside = holds(s, parts())
    const writing = open() && inside(compose()?.anchor)
    return {
      closed: !!stored && !writing,
      comments: props.block.threads.filter((t) => inside(t.anchor)).length,
      pending: pending().filter((c) => inside(c.anchor)).length,
      updated: stored ? changedSince(s, stored) : 0,
    }
  }
  // A closed section that hides unread text keeps the block's mark: all of a new block, and each
  // section that differs from what was last read.
  const lastRead = createMemo(() => {
    const old = props.mark?.before
    const sections = old ? [...sectionsOf(old.tree, old).byHeading.values()] : []
    return new Map(sections.map((s) => [s.key, s.hashes]))
  })
  const hides = (s: Section) => {
    const was = lastRead().get(s.key)
    return !props.mark?.read && !!props.mark && (!was || changedSince(s, was) > 0)
  }
  const unread = () =>
    all().filter((s) => {
      const state = sectionState(s)
      return state.closed && (state.updated > 0 || hides(s))
    })

  // Shift-click closes or opens every heading of that level on the page.
  const toggle = (s: Section, shift: boolean) => {
    const close = !sectionState(s).closed
    if (!shift) return fold([s], close)
    document.dispatchEvent(new window.CustomEvent(FOLD_LEVEL, { detail: [s.level, close] }))
  }
  onMount(() => {
    const onLevel = (e: Event) => {
      const [level, close] = (e as CustomEvent<[number, boolean]>).detail
      fold(
        all().filter((s) => s.foldable && s.level === level),
        close,
      )
    }
    // A jump to this block opens what changed inside it.
    const onReveal = (e: Event) => {
      if ((e as CustomEvent<string>).detail === props.block.id) fold(unread(), false)
    }
    document.addEventListener(FOLD_LEVEL, onLevel)
    document.addEventListener(REVEAL, onReveal)
    onCleanup(() => {
      document.removeEventListener(FOLD_LEVEL, onLevel)
      document.removeEventListener(REVEAL, onReveal)
    })
  })

  // The quoted text stays highlighted while its comment box is open.
  createEffect(() => {
    const range = open() ? (quoted() ?? props.ui.quoteRange()) : null
    if (!open()) setQuoted(null)
    markQuote(range)
  })

  onMount(() => {
    const dismiss = () => setSelected(null)
    const onPointerDown = (e: MouseEvent) => {
      if (!menu?.contains(e.target as Node)) dismiss()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss()
    }
    const onSelection = () => {
      if (!window.getSelection()?.toString().trim()) dismiss()
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKey)
    document.addEventListener("selectionchange", onSelection)
    onCleanup(() => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("selectionchange", onSelection)
      markQuote(null)
    })
  })

  // A non-empty selection inside the block offers the menu just above it.
  const onMouseUp = () => {
    if (props.coarse) return
    const selection = window.getSelection()
    const text = selection?.toString().trim() ?? ""
    if (props.readOnly) return
    if (!selection || !text || selection.rangeCount === 0) return
    const range = selection.getRangeAt(0)
    if (!content.contains(range.commonAncestorContainer)) return
    const rect = range.getBoundingClientRect()
    const x = Math.min(
      Math.max(rect.left + rect.width / 2, MENU_HALF_WIDTH),
      window.innerWidth - MENU_HALF_WIDTH,
    )
    const at = range.commonAncestorContainer
    const el = at instanceof Element ? at : at.parentElement
    if (el?.closest("[data-notes]")) return
    const { anchor } = partAt(el)
    setSelected({ quote: text.slice(0, 500), anchor, range: range.cloneRange(), x, y: rect.top })
  }

  const comment = (s: Selected) => {
    setQuoted(s.range)
    props.drafts.startCompose(props.block.id, s.quote, s.anchor)
    setSelected(null)
    window.getSelection()?.removeAllRanges()
  }

  const quoteReply = (s: Selected) => {
    setSelected(null)
    quoteInReply(props.drafts, s.quote)
  }

  // A tap on the block's prose selects it for commenting (a touch device only). Links, buttons,
  // inputs, Ask options and frames keep their own tap; a drag or a long press is a scroll or a
  // text selection, not a tap.
  let down: { x: number; y: number; t: number } | null = null
  const onPointerDown = (e: PointerEvent) => {
    down = props.coarse && !props.readOnly ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null
  }
  const onPointerUp = (e: PointerEvent) => {
    const start = down
    down = null
    if (!start || !isTap(start, { x: e.clientX, y: e.clientY, t: e.timeStamp })) return
    const el = e.target as Element
    if (el.closest(OWN_TAP) || !content.contains(el)) return
    if (window.getSelection()?.toString().trim()) return
    const current = props.ui.target()
    const part = partAt(el)
    // Between the pieces of a block there is nothing to pick.
    if (parts().size > 0 && !part.anchor) return props.ui.setTarget(null)
    const same = current?.block === props.block.id && current.anchor === part.anchor
    props.ui.setTarget(same ? null : { block: props.block.id, ...part })
  }

  // The comments at one place: a piece's key, or null for the block's own.
  const notes = (key: string | null) => {
    const drafted = createMemo(() => pending().filter((c) => place(c.anchor, stale(c.at)) === key))
    const sent = createMemo(() =>
      props.block.threads.filter((t) => place(t.anchor, t.status === "outdated") === key),
    )
    const composing = () => open() && place(compose()?.anchor) === key
    return (
      <Show when={drafted().length > 0 || sent().length > 0 || (!props.coarse && composing())}>
        <div data-notes class="text-body">
          <Show
            when={!props.coarse}
            fallback={
              <BlockChips
                pending={drafted()}
                threads={sent()}
                onOpen={() => props.ui.openThread({ block: props.block.id })}
              />
            }
          >
            <div class="mt-3 flex flex-col gap-2">
              <For each={drafted()}>
                {(c) => (
                  <PendingComment
                    comment={c}
                    stale={stale(c.at)}
                    scope={props.workstream}
                    onEdit={() => props.drafts.startEdit(c.id)}
                    onRemove={() => props.drafts.removeComment(c.id)}
                  />
                )}
              </For>
              <Show when={composing()}>
                <ComposeBox
                  quote={compose()?.quote}
                  anchor={compose()?.anchor}
                  text={compose()?.text ?? ""}
                  onText={(t) => props.drafts.setComposeText(t)}
                  images={compose()?.images ?? []}
                  onImages={(names) => props.drafts.setComposeImages(names)}
                  scope={props.workstream}
                  editing={compose()?.editing !== undefined}
                  onCancel={() => props.drafts.cancelCompose()}
                  onAdd={() => props.drafts.addComment()}
                />
              </Show>
              <SentThread items={sent()} scope={props.workstream} />
            </div>
          </Show>
        </div>
      </Show>
    )
  }

  const tools = (part: Part) => (
    <>
      <Show when={!props.coarse && !props.readOnly}>
        <span aria-hidden="true" class="part-bridge" />
        <button
          type="button"
          aria-label={`Comment on this ${partWord(part.kind)}`}
          onClick={() => props.drafts.startCompose(props.block.id, part.lead, part.anchor)}
          class="part-add flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-float"
        >
          <Icon name="plus" class="size-3.5" />
        </button>
      </Show>
      {notes(partKey(part.anchor))}
    </>
  )

  return (
    // The row's hover box includes the gutter to its left, so moving onto the "+" keeps it shown.
    <div
      ref={root}
      class={`group/block relative -ml-10 pl-10 ${props.arrival === "new" ? "block-enter" : ""} ${props.arrival ? "block-flash" : ""}`}
      id={`block-${props.block.id}`}
      data-block={props.block.id}
      data-mark={props.mark && !props.mark.read ? props.mark.kind : ""}
      data-change={props.block.id}
      data-read-hold={unread().length > 0 ? "" : undefined}
    >
      <Show when={props.mark}>
        {(m) => (
          <ChangeMark
            mark={m()}
            at={props.block.updatedAt}
            diffOpen={diffOpen()}
            onDiff={() => setDiffOpen(!diffOpen())}
            onUnread={() => props.onUnread?.()}
          />
        )}
      </Show>
      <Show when={!props.coarse && !props.readOnly && parts().size === 0}>
        <button
          type="button"
          aria-label="Comment on this block"
          onClick={() => props.drafts.startCompose(props.block.id)}
          class="gutter absolute top-0 hidden size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-float group-focus-within/block:flex group-hover/block:flex"
        >
          <Icon name="plus" class="size-3.5" />
        </button>
      </Show>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: text selection is a pointer gesture; the gutter button is the keyboard path */}
      <div
        ref={content}
        class={`block-body min-w-0 ${props.coarse ? "-mx-2 rounded-md px-2" : ""}`}
        classList={{ "change-apart": !!apart() }}
        data-targeted={props.ui.target()?.block === props.block.id && !props.ui.target()?.anchor}
        onMouseUp={onMouseUp}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <Show when={apart()}>
          {(old) => (
            <div class="min-w-0 text-muted-foreground">
              <p class="text-caption font-semibold">Before</p>
              <ReadOnlyBlock
                workstream={props.workstream}
                block={old()}
                assetUrl={props.assetUrl}
              />
            </div>
          )}
        </Show>
        <div class={apart() ? "min-w-0" : "contents"}>
          <Show when={apart()}>
            <p class="text-caption font-semibold text-agent-ink">Now</p>
          </Show>
          <Blocks
            node={inline() ?? props.block.tree}
            ctx={{
              folds: {
                sections: sections(),
                state: sectionState,
                toggle,
                open: (s) => fold([s], false),
              },
              parts: {
                map: parts(),
                targeted: (part) =>
                  props.ui.target()?.block === props.block.id &&
                  props.ui.target()?.anchor === part.anchor,
                tools,
              },
              workstream: props.workstream,
              block: props.block,
              stopped: props.stopped,
              actions: props.actions,
              assetUrl: props.assetUrl,
              lines: props.readOnly
                ? undefined
                : {
                    commented,
                    comment: (anchor, quote) =>
                      props.drafts.startCompose(props.block.id, quote, anchor),
                  },
            }}
          />
        </div>
      </div>
      <Show when={selected()}>
        {(s) => (
          // Pressing the menu keeps the text selection; otherwise the press would clear it first.
          <div
            ref={menu}
            role="toolbar"
            aria-label="Selection actions"
            onMouseDown={(e) => e.preventDefault()}
            style={{ left: `${s().x}px`, top: `${s().y - 8}px` }}
            class="fixed z-20 flex -translate-x-1/2 -translate-y-full items-center gap-1 rounded-pill border border-border bg-card p-1 shadow-float"
          >
            <button
              type="button"
              onClick={() => comment(s())}
              class="inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-caption font-medium text-foreground hover:bg-muted"
            >
              <Icon name="quote" class="size-3.5" /> Comment
            </button>
            <button
              type="button"
              onClick={() => quoteReply(s())}
              class="inline-flex h-8 items-center rounded-pill px-3 text-caption font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Quote in reply
            </button>
          </div>
        )}
      </Show>
      <Show when={diffOpen()}>
        <ComparedWith since={props.mark?.since} />
      </Show>
      <Show when={props.error}>
        <p class="mt-2 text-small text-destructive">{props.error}</p>
      </Show>
      {notes(null)}
    </div>
  )
}
