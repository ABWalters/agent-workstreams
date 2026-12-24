// One block on the page, with its comment layer: the gutter "+" on hover, a tap, a text selection
// that offers Comment or Quote in reply, a count where there are comments, and the popover over
// them. A block of several pieces (parts.ts) takes comments piece by piece.

import type { BlockView } from "@status-hub/contract"
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { partKey, partWord } from "../shared/anchor.ts"
import type { Actions } from "./actions.ts"
import { createBlockComments } from "./block-comments.tsx"
import type { Mark } from "./changes.ts"
import { ChangeMark, ComparedWith } from "./components/ChangeMark.tsx"
import { ReadOnlyBlock } from "./components/ReadOnlyBlock.tsx"
import type { SectionState } from "./components/Section.tsx"
import { Icon } from "./components/ui.tsx"
import type { Drafts } from "./drafts.ts"
import { foldsFor } from "./folds.ts"
import { type Part, partsOf } from "./parts.ts"
import { Blocks } from "./render/Tree.tsx"
import { changedSince, holds, type Section, sectionsOf } from "./sections.ts"
import { REVEAL } from "./sent.ts"
import type { PageUi } from "./target.ts"
import { treeDiff } from "./tree-diff.ts"

type Selected = {
  quote: string
  anchor?: string
  range: Range
  x: number
  y: number
  below: boolean
}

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
  const parts = createMemo(() => partsOf(inline() ?? props.block.tree))
  const layer = createBlockComments(props, { content: () => content, root: () => root, parts })
  const { commented, shown, place, pending, stale, notes } = layer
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
    const writing = layer.writing() && inside(props.drafts.state().compose?.anchor)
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

  const tools = (part: Part) => (
    <>
      <Show when={!props.coarse && !props.readOnly}>
        <span aria-hidden="true" class="part-bridge" />
        <button
          type="button"
          aria-label={`Comment on this ${partWord(part.kind)}`}
          onClick={() => {
            props.ui.setOpen(null)
            props.drafts.startCompose(props.block.id, part.lead, part.anchor)
          }}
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
          onClick={() => {
            props.ui.setOpen(null)
            props.drafts.startCompose(props.block.id)
          }}
          class="gutter absolute top-0 hidden size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-float group-focus-within/block:flex group-hover/block:flex"
        >
          <Icon name="plus" class="size-3.5" />
        </button>
      </Show>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: text selection is a pointer gesture; the gutter button is the keyboard path */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a finger taps here; the keyboard path is the gutter button */}
      <div
        ref={content}
        class={`block-body min-w-0 ${props.coarse ? "-mx-2 rounded-md px-2" : ""}`}
        classList={{ "change-apart": !!apart() }}
        data-targeted={shown() !== null && !place(shown()?.anchor)}
        onMouseUp={layer.onMouseUp}
        onPointerDown={layer.onPointerDown}
        onPointerUp={layer.onPointerUp}
        onClick={layer.onClick}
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
                targeted: (part) => !!shown()?.anchor && shown()?.anchor === part.anchor,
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
                    comment: (anchor, quote) => {
                      props.ui.setOpen(null)
                      props.drafts.startCompose(props.block.id, quote, anchor)
                    },
                  },
            }}
          />
        </div>
      </div>
      {layer.selectionMenu()}
      <Show when={diffOpen()}>
        <ComparedWith since={props.mark?.since} />
      </Show>
      <Show when={props.error}>
        <p class="mt-2 text-small text-destructive">{props.error}</p>
      </Show>
      {notes(null)}
      {layer.discussion()}
    </div>
  )
}
