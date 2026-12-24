// A block's comment layer: a tap or a text selection that starts one, the count where there are
// comments, and the popover over them. What a tap does is the core's (comments.ts).

import type { BlockView, Thread, TreeNode } from "@status-hub/contract"
import { partKey, partWord } from "@status-hub/contract"
import { commentTap, type Place, typedIn } from "@status-hub/core"
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import type { Part } from "../shared/parts.ts"
import { resolveThread } from "./api.ts"
import { CommentPopover } from "./components/CommentPopover.tsx"
import { ComposeBox, PendingComment, type ThreadActs, ThreadCard } from "./components/Comments.tsx"
import { Icon } from "./components/ui.tsx"
import type { CommentDraft, Drafts } from "./drafts.ts"
import { markQuote, quoteInReply } from "./quote.ts"
import { notify } from "./snackbar.ts"
import { isTap, OWN_TAP, type PageUi, partAt } from "./target.ts"

type Selected = {
  quote: string
  anchor?: string
  range: Range
  x: number
  y: number
  below: boolean
}

const MENU_HALF_WIDTH = 120
const SELECTION_MS = 250

type Props = {
  workstream: string
  block: BlockView
  drafts: Drafts
  ui: PageUi
  coarse: boolean
  shellBox?: boolean
  readOnly?: boolean
}

export function createBlockComments(
  props: Props,
  frame: {
    content: () => HTMLDivElement
    root: () => HTMLDivElement
    parts: () => Map<TreeNode, Part>
  },
) {
  const { parts } = frame
  let menu: HTMLDivElement | undefined
  const [selected, setSelected] = createSignal<Selected | null>(null)
  const [quoted, setQuoted] = createSignal<Range | null>(null)
  const compose = () => props.drafts.state().compose
  const open = () => compose()?.block === props.block.id
  // Where the popover is: on the box being written, else on the discussion being read.
  const shown = createMemo((): Place | null => {
    const at = open() ? compose() : props.ui.open()
    return at?.block === props.block.id ? { block: at.block, anchor: at.anchor } : null
  })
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

  const keys = createMemo(() => new Set([...parts().values()].map((p) => partKey(p.anchor))))
  // Where a comment shows: under its piece, or (null) under the block, which also takes the ones
  // whose piece is gone or may no longer be the same after a change.
  const place = (anchor: string | undefined, old = false) => {
    const key = partKey(anchor)
    return !old && key && keys().has(key) ? key : null
  }

  // The quoted text stays highlighted while its comment box is open.
  createEffect(() => {
    const range = open() ? (quoted() ?? props.ui.quoteRange()) : null
    if (!open()) setQuoted(null)
    markQuote(range)
  })

  onMount(() => {
    const hide = () => setSelected(null)
    const onPointerDown = (e: MouseEvent) => {
      if (!menu?.contains(e.target as Node)) hide()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide()
    }
    const onSelection = () => {
      if (!window.getSelection()?.toString().trim()) hide()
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

  // A non-empty selection inside the block offers Comment and Quote in reply: above it for a
  // pointer, below it for a finger (the phone's own menu takes the space above).
  const offer = () => {
    const selection = window.getSelection()
    const text = selection?.toString().trim() ?? ""
    if (props.shellBox || props.readOnly || !selection || !text || selection.rangeCount === 0)
      return
    const range = selection.getRangeAt(0)
    const at = range.commonAncestorContainer
    const el = at instanceof Element ? at : at.parentElement
    if (!frame.content().contains(at) || el?.closest("[data-notes]")) return
    const rect = range.getBoundingClientRect()
    const x = Math.min(
      Math.max(rect.left + rect.width / 2, MENU_HALF_WIDTH),
      window.innerWidth - MENU_HALF_WIDTH,
    )
    const below = props.coarse
    const { anchor } = partAt(el)
    const y = below ? rect.bottom : rect.top
    setSelected({ quote: text.slice(0, 500), anchor, range: range.cloneRange(), x, y, below })
  }
  const onMouseUp = () => {
    if (!props.coarse) offer()
  }
  // A finger's selection has no release event of its own: offer once the handles rest.
  onMount(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      clearTimeout(timer)
      if (props.coarse) timer = setTimeout(offer, SELECTION_MS)
    }
    document.addEventListener("selectionchange", later)
    onCleanup(() => {
      clearTimeout(timer)
      document.removeEventListener("selectionchange", later)
    })
  })

  const comment = (s: Selected) => {
    setQuoted(s.range)
    props.ui.setOpen(null)
    props.drafts.startCompose(props.block.id, s.quote, s.anchor)
    setSelected(null)
    window.getSelection()?.removeAllRanges()
  }

  const quoteReply = (s: Selected) => {
    setSelected(null)
    quoteInReply(props.drafts, s.quote)
  }

  const discussed = (at: Place) => {
    const key = place(at.anchor)
    return (
      pending().some((c) => place(c.anchor, stale(c.at)) === key) ||
      props.block.threads.some((t) => place(t.anchor, t.status === "outdated") === key)
    )
  }
  const dismiss = () => {
    if (compose()) props.drafts.cancelCompose()
    props.ui.setOpen(null)
  }
  // A tap elsewhere never throws typed text or pictures away: only Cancel does.
  const leave = () => {
    if (!typedIn(compose())) dismiss()
  }
  // Opens the box on a new comment, unless another one holds something.
  const begin = (quote?: string, anchor?: string) => {
    if (typedIn(compose())) return
    props.ui.setOpen(null)
    props.drafts.startCompose(props.block.id, quote, anchor)
  }

  // A tap on the block's prose comments on it (a touch device only). Links, buttons, inputs, Ask
  // options and frames keep their own tap; a drag or a long press is a scroll or a selection. It
  // acts on the click, so the box may take the keyboard.
  let down: { x: number; y: number; t: number } | null = null
  let tapped = false
  const onPointerDown = (e: PointerEvent) => {
    tapped = false
    down = props.coarse && !props.readOnly ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null
  }
  const onPointerUp = (e: PointerEvent) => {
    tapped = !!down && isTap(down, { x: e.clientX, y: e.clientY, t: e.timeStamp })
    down = null
  }
  const onClick = (e: MouseEvent) => {
    if (!tapped) return
    tapped = false
    const el = e.target as Element
    if (el.closest(OWN_TAP) || !frame.content().contains(el)) return
    if (window.getSelection()?.toString().trim()) return
    const part = partAt(el)
    // Between the pieces of a block there is nothing to pick.
    const at =
      parts().size > 0 && !part.anchor ? null : { block: props.block.id, anchor: part.anchor }
    const now = { open: props.ui.open(), compose: compose() }
    const todo = commentTap(now, at, !!at && discussed(at))
    if (todo === "ignore") return
    dismiss()
    if (todo === "discussion") props.ui.setOpen(at)
    if (todo === "compose") props.drafts.startCompose(props.block.id, part.lead, part.anchor)
  }

  const acts: ThreadActs = {
    reply: (t) => {
      props.ui.setOpen(shown())
      props.drafts.startCompose(props.block.id, undefined, t.anchor, t.id)
    },
    resolve: (t, resolved) => {
      const set = (on: boolean) =>
        void resolveThread(props.workstream, t.id, on).catch(() =>
          notify({ text: "Could not reach the hub. Try again." }),
        )
      set(resolved)
      if (resolved)
        notify({ text: "Resolved", action: { label: "Undo", run: () => set(false) }, undo: true })
    },
  }

  // A whole piece's words are already highlighted: only chosen words are quoted in the box.
  const picked = () => {
    const c = compose()
    const whole = [...parts().values()].some((p) => p.lead === c?.quote)
    return c?.thread || whole ? undefined : c?.quote
  }
  const boxFor = () => (
    <div class="px-3 py-2">
      <ComposeBox
        quote={picked()}
        anchor={compose()?.thread ? undefined : compose()?.anchor}
        thread={compose()?.thread}
        kind={partKind()}
        text={compose()?.text ?? ""}
        onText={(t) => props.drafts.setComposeText(t)}
        images={compose()?.images ?? []}
        onImages={(names) => props.drafts.setComposeImages(names)}
        scope={props.workstream}
        editing={compose()?.editing !== undefined}
        onCancel={() => props.drafts.cancelCompose()}
        onAdd={() => props.drafts.addComment()}
      />
    </div>
  )
  const partKind = () => {
    const anchor = shown()?.anchor
    const part = [...parts().values()].find((p) => p.anchor === anchor)
    return part ? partWord(part.kind) : "block"
  }
  const pendingCard = (c: CommentDraft) => (
    <Show when={compose()?.editing !== c.id}>
      <PendingComment
        comment={c}
        stale={stale(c.at)}
        scope={props.workstream}
        onEdit={() => {
          props.ui.setOpen(shown())
          props.drafts.startEdit(c.id)
        }}
        onRemove={() => props.drafts.removeComment(c.id)}
      />
    </Show>
  )

  // What is at one place: its threads, then pending comments that start a thread of their own.
  const at = (key: string | null) => {
    const threads = () =>
      props.block.threads.filter((t) => place(t.anchor, t.status === "outdated") === key)
    const known = () => new Set(props.block.threads.map((t) => t.id))
    const fresh = () =>
      pending().filter(
        (c) => (!c.thread || !known().has(c.thread)) && place(c.anchor, stale(c.at)) === key,
      )
    return { threads, fresh }
  }
  const repliesTo = (t: Thread) => pending().filter((c) => c.thread === t.id)

  const popover = () => {
    const key = () => place(shown()?.anchor)
    const here = () => at(key())
    const threads = createMemo(() =>
      [...here().threads()].sort(
        (a, b) => Number(a.status === "resolved") - Number(b.status === "resolved"),
      ),
    )
    // The box sits in the thread it replies to, else at the foot.
    const inThread = () => threads().some((t) => t.id === compose()?.thread)
    const target = () => {
      const anchor = shown()?.anchor
      const piece = [...frame.content().querySelectorAll("[data-part]")].find(
        (el) => el.getAttribute("data-part") === anchor,
      )
      return quoted() ?? props.ui.quoteRange() ?? piece ?? frame.content()
    }
    return (
      <CommentPopover
        label="Comments"
        target={target}
        root={frame.root}
        column={frame.content}
        onClose={leave}
      >
        <For each={threads()}>
          {(t) => (
            <ThreadCard
              thread={t}
              scope={props.workstream}
              acts={props.readOnly ? undefined : acts}
            >
              <For each={repliesTo(t)}>{pendingCard}</For>
              <Show when={!props.shellBox && open() && compose()?.thread === t.id}>{boxFor()}</Show>
            </ThreadCard>
          )}
        </For>
        <For each={here().fresh()}>{pendingCard}</For>
        <Show when={!props.shellBox && open() && !inThread()}>{boxFor()}</Show>
        <Show when={!open() && !props.readOnly}>
          <button
            type="button"
            class="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 text-small font-semibold text-foreground hover:bg-muted"
            onClick={() => {
              const anchor = shown()?.anchor
              const lead = [...parts().values()].find((p) => p.anchor === anchor)?.lead
              props.drafts.startCompose(props.block.id, lead, anchor)
            }}
          >
            <Icon name="plus" class="size-3.5" /> New comment
          </button>
        </Show>
      </CommentPopover>
    )
  }

  // The count at a place that has comments: it opens them.
  const notes = (key: string | null) => {
    const here = at(key)
    const waiting = () =>
      pending().filter((c) => place(c.anchor, stale(c.at)) === key).length +
      here
        .threads()
        .flatMap(repliesTo)
        .filter((c) => place(c.anchor, stale(c.at)) !== key).length
    const total = () => here.threads().length + here.fresh().length
    const open = () => here.threads().filter((t) => t.status !== "resolved").length
    const anchor = () => [...parts().values()].find((p) => partKey(p.anchor) === key)?.anchor
    const label = () =>
      [
        `${total()} ${total() === 1 ? "comment" : "comments"}`,
        waiting() ? `${waiting()} pending` : open() === 0 && !here.fresh().length ? "resolved" : "",
      ]
        .filter(Boolean)
        .join(", ")
    return (
      <Show when={total() > 0}>
        <div data-notes class="flex justify-end">
          <button
            type="button"
            aria-label={label()}
            data-mark-pending={waiting() > 0 ? "" : undefined}
            class={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-pill border px-2 text-caption font-semibold ${waiting() ? "border-dashed border-border-strong bg-muted text-foreground" : "border-border bg-card text-muted-foreground"}`}
            onClick={() => {
              const next = { block: props.block.id, anchor: anchor() }
              if (typedIn(compose())) return
              const same = shown() && place(shown()?.anchor) === key
              dismiss()
              if (!same) props.ui.setOpen(next)
            }}
          >
            <Icon name={open() || waiting() ? "comment" : "check"} class="size-3.5" />
            {total()}
          </button>
        </div>
      </Show>
    )
  }

  const selectionMenu = () => (
    <Show when={selected()}>
      {(s) => (
        // Pressing the menu keeps the text selection; otherwise the press would clear it first.
        <div
          ref={menu}
          role="toolbar"
          aria-label="Selection actions"
          onMouseDown={(e) => e.preventDefault()}
          style={{ left: `${s().x}px`, top: `${s().below ? s().y + 14 : s().y - 8}px` }}
          class={`${s().below ? "" : "-translate-y-full"} fixed z-20 flex -translate-x-1/2 items-center gap-1 rounded-pill border border-border bg-card p-1 shadow-float`}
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
  )
  // With the shell's box, a new comment at a quiet place needs no popover: the highlight is enough.
  const worth = () => {
    const at = shown()
    return !!at && (!props.shellBox || !open() || discussed(at))
  }
  const discussion = () => <Show when={worth()}>{popover()}</Show>

  return {
    commented,
    shown,
    place,
    pending,
    stale,
    writing: open,
    notes,
    discussion,
    selectionMenu,
    begin,
    onMouseUp,
    onPointerDown,
    onPointerUp,
    onClick,
  }
}
