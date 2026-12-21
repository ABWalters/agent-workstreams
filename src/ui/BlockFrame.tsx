// One block on the page, with its comment layer: the gutter "+" on hover, a text selection that
// offers Comment or Quote in reply, the box under the block when Comment or "+" opens it, pending
// comments as drafts, the sent thread, and the block's own rejection message after a failed send.
import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import type { BlockView } from "../shared/types.ts"
import type { Actions } from "./actions.ts"
import { MarkBar, MarkLabel, WordDiff } from "./components/Changes.tsx"
import { ComposeBox, PendingComment, SentThread } from "./components/Comments.tsx"
import { BlockChips } from "./components/TouchComment.tsx"
import { Icon } from "./components/ui.tsx"
import type { Drafts } from "./drafts.ts"
import { markQuote, quoteInReply } from "./quote.ts"
import { Blocks } from "./render/Tree.tsx"
import type { Unseen } from "./seen.ts"
import { isTap, OWN_TAP, type PageUi } from "./target.ts"

type Selected = { quote: string; range: Range; x: number; y: number }

const MENU_HALF_WIDTH = 120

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
  // The change mark, when this block is new or updated and not yet seen.
  mark?: Unseen
  // Set for a block that arrived or changed while the page is open: plays the arrival motion.
  arrival?: "new" | "updated"
  // Called once the block has been half in view for 1.5 s (after its mark fades).
  onSeen?: () => void
  // A finished page is read only: no gutter "+", no selection menu, no line comments. Comments that
  // exist stay readable.
  readOnly?: boolean
}) {
  let content!: HTMLDivElement
  let menu: HTMLDivElement | undefined
  let root!: HTMLDivElement
  const [fading, setFading] = createSignal(false)
  const [diff, setDiff] = createSignal(false)
  const changed = () => props.mark?.state === "updated" && props.block.previous !== undefined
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

  // A marked block counts as seen once half of it has been in view for 1.5 s; its mark then fades.
  createEffect(() => {
    if (!props.mark || fading()) return
    let dwell: ReturnType<typeof setTimeout> | undefined
    let fade: ReturnType<typeof setTimeout> | undefined
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry && entry.intersectionRatio >= 0.5) {
          dwell ??= setTimeout(() => {
            setFading(true)
            fade = setTimeout(() => props.onSeen?.(), 600)
          }, 1500)
        } else {
          clearTimeout(dwell)
          dwell = undefined
        }
      },
      { threshold: [0.5] },
    )
    io.observe(root)
    onCleanup(() => {
      io.disconnect()
      clearTimeout(dwell)
      clearTimeout(fade)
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
    setSelected({ quote: text.slice(0, 500), range: range.cloneRange(), x, y: rect.top })
  }

  const comment = (s: Selected) => {
    setQuoted(s.range)
    props.drafts.startCompose(props.block.id, s.quote)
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
    props.ui.setTarget(current?.block === props.block.id ? null : { block: props.block.id })
  }

  return (
    // The row's hover box includes the gutter to its left, so moving onto the "+" keeps it shown.
    <div
      ref={root}
      class={`group/block relative -ml-10 pl-10 ${props.arrival === "new" ? "block-enter" : ""} ${props.arrival ? "block-flash" : ""}`}
      id={`block-${props.block.id}`}
      data-block={props.block.id}
      data-mark={props.mark?.state ?? ""}
    >
      <Show when={props.mark}>
        {(m) => (
          <>
            <MarkBar fading={fading()} />
            <MarkLabel mark={m()} at={props.block.updatedAt} fading={fading()} />
          </>
        )}
      </Show>
      <Show when={!props.coarse && !props.readOnly}>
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
        data-targeted={props.ui.target()?.block === props.block.id}
        onMouseUp={onMouseUp}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <Blocks
          node={props.block.tree}
          ctx={{
            workstream: props.workstream,
            block: props.block,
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
      <Show when={changed()}>
        <div class="mt-2">
          <button
            type="button"
            onClick={() => setDiff(!diff())}
            class="inline-flex h-7 items-center rounded-pill border border-border-strong bg-card px-3 text-caption text-foreground"
          >
            {diff() ? "Hide changes" : "Show changes"}
          </button>
          <Show when={diff()}>
            <div class="mt-2 rounded-md border border-border bg-card p-3">
              <WordDiff previous={props.block.previous ?? ""} current={props.block.source ?? ""} />
            </div>
          </Show>
        </div>
      </Show>
      <Show when={props.error}>
        <p class="mt-2 text-small text-destructive">{props.error}</p>
      </Show>
      <Show when={props.coarse}>
        <Show when={pending().length > 0 || props.block.threads.length > 0}>
          <BlockChips
            pending={pending()}
            threads={props.block.threads}
            onOpen={() => props.ui.openThread({ block: props.block.id })}
          />
        </Show>
      </Show>
      <Show
        when={!props.coarse && (pending().length > 0 || open() || props.block.threads.length > 0)}
      >
        <div class="mt-3 flex flex-col gap-2">
          <For each={pending()}>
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
          <Show when={open()}>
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
          <SentThread items={props.block.threads} scope={props.workstream} />
        </div>
      </Show>
    </div>
  )
}
