// Commenting with a finger (direction B): tap a block to select it, then act from the bottom. The
// action bar names the target and offers Comment; the comment sheet is the one composer; threads
// and drafts sit under a block as chips and open in the thread sheet. All of it holds drafts only:
// comments go with the page's one Send.

import type { BlockView, Thread } from "@status-hub/contract"
import { createSignal, For, Show } from "solid-js"
import { anchorLabel } from "../../shared/anchor.ts"
import type { CommentDraft, Drafts } from "../drafts.ts"
import { quoteInReply } from "../quote.ts"
import type { PageUi, Target } from "../target.ts"
import { Composer } from "./Composer.tsx"
import { Pictures } from "./Pictures.tsx"
import { Sheet } from "./Sheet.tsx"
import { clock } from "./Updates.tsx"
import { Icon } from "./ui.tsx"

// A short name for a block: its first heading, else the start of its text.
export function blockLabel(id: string): string {
  const el = document.getElementById(`block-${id}`)
  const text = (el?.querySelector("h1, h2, h3, h4")?.textContent ?? el?.textContent ?? "").trim()
  return text.length > 48 ? `${text.slice(0, 47)}…` : text || "this block"
}

const pill =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-pill px-4 text-ui font-semibold"

// Replaces the reply composer in the dock while a block is selected.
export function ActionBar(props: { target: Target; drafts: Drafts; ui: PageUi }) {
  const comment = () => {
    const t = props.target
    props.ui.setQuoteRange(t.range ?? null)
    props.drafts.startCompose(t.block, t.quote ?? t.lead, t.anchor)
    props.ui.setTarget(null)
    window.getSelection()?.removeAllRanges()
  }
  const reply = () => {
    const quote = props.target.quote
    if (!quote) return
    props.ui.setTarget(null)
    quoteInReply(props.drafts, quote)
  }
  return (
    <div
      data-action-bar
      role="toolbar"
      aria-label="Comment actions"
      class="action-bar fixed z-30 rounded-lg border border-border bg-card p-2.5 pl-3.5 shadow-float"
    >
      <div class="flex min-h-9 items-center gap-2">
        <p class="min-w-0 flex-1 truncate text-caption text-muted-foreground">
          <Show
            when={props.target.quote}
            fallback={
              <>
                On{" "}
                <span class="font-semibold text-foreground">
                  {props.target.lead ?? blockLabel(props.target.block)}
                </span>
              </>
            }
          >
            {(quote) => <span class="font-serif italic text-foreground">“{quote()}”</span>}
          </Show>
        </p>
        <button
          type="button"
          aria-label="Clear selection"
          class="inline-flex size-11 items-center justify-center rounded-pill text-muted-foreground"
          onClick={() => props.ui.setTarget(null)}
        >
          <Icon name="x" class="size-4" />
        </button>
      </div>
      <div class="mt-1 flex gap-2">
        <button
          type="button"
          class={`${pill} flex-1 bg-agent text-agent-foreground`}
          onClick={comment}
        >
          <Icon name="comment" class="size-4" /> Comment
        </button>
        <Show when={props.target.quote}>
          <button
            type="button"
            class={`${pill} border border-border-strong text-foreground`}
            onClick={reply}
          >
            Quote in reply
          </button>
        </Show>
      </div>
    </div>
  )
}

// The one composer on a phone. Add holds the comment until the page's Send.
export function CommentSheet(props: { drafts: Drafts }) {
  const compose = () => props.drafts.state().compose
  const close = () => props.drafts.cancelCompose()
  return (
    <Show when={compose()}>
      {(c) => (
        <Sheet
          label="Comment"
          onClose={close}
          scrimCloses={c().text.trim() === "" && !c().images?.length}
        >
          <div class="flex min-h-9 items-center gap-2">
            <p class="min-w-0 flex-1 truncate text-caption text-muted-foreground">
              {c().editing ? "Edit comment on " : "Comment on "}
              <span class="font-semibold text-foreground">{blockLabel(c().block)}</span>
              <Show when={c().anchor}>
                {(a) => <span class="text-muted-foreground"> · {anchorLabel(a())}</span>}
              </Show>
            </p>
            <button
              type="button"
              aria-label="Close"
              class="inline-flex size-11 items-center justify-center rounded-pill text-muted-foreground"
              onClick={close}
            >
              <Icon name="x" class="size-4" />
            </button>
          </div>
          <Show when={c().quote}>
            <blockquote class="mt-1 line-clamp-3 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
              {c().quote}
            </blockquote>
          </Show>
          <Composer
            bare
            autofocus
            label="Comment on this block"
            placeholder="Comment on this block…"
            rows={2}
            scope={props.drafts.workstream}
            text={c().text}
            onText={(text) => props.drafts.setComposeText(text)}
            images={c().images ?? []}
            onImages={(names) => props.drafts.setComposeImages(names)}
            notice={<p class="mt-1 text-caption text-muted-foreground">Held until you send</p>}
            primary={{
              label: c().editing ? "Save comment" : "Add comment",
              tone: "ink",
              disabled: c().text.trim() === "" && !c().images?.length,
              onClick: () => props.drafts.addComment(),
            }}
          />
        </Sheet>
      )}
    </Show>
  )
}

const chip =
  "inline-flex h-7.5 max-w-full items-center gap-1.5 rounded-pill px-3 text-caption text-foreground"

// Under a block on a phone: a dashed chip per pending comment, and one chip for the thread.
export function BlockChips(props: {
  pending: CommentDraft[]
  threads: Thread[]
  onOpen: () => void
}) {
  const current = () => props.threads.filter((t) => t.status === "current").length
  const outdated = () => props.threads.filter((t) => t.status === "outdated").length
  const resolved = () => props.threads.filter((t) => t.status === "resolved").length
  const summary = () =>
    [
      current() > 0 ? `${current()} ${current() === 1 ? "comment" : "comments"}` : "",
      outdated() > 0 ? `${outdated()} outdated` : "",
      resolved() > 0 ? `${resolved()} resolved` : "",
    ]
      .filter(Boolean)
      .join(" · ")
  return (
    <div class="mt-3 flex flex-wrap gap-2">
      <For each={props.pending}>
        {(c) => (
          <button
            type="button"
            class={`${chip} border border-dashed border-border-strong bg-muted`}
            onClick={props.onOpen}
          >
            <span class="shrink-0 font-semibold">You:</span>
            <span class="max-w-44 truncate">
              {c.text || `${c.images?.length ?? 0} image${c.images?.length === 1 ? "" : "s"}`}
            </span>
          </button>
        )}
      </For>
      <Show when={props.threads.length > 0}>
        <button type="button" class={`${chip} border border-border bg-card`} onClick={props.onOpen}>
          <Icon name="comment" class="size-3.5" />
          {summary()}
        </button>
      </Show>
    </div>
  )
}

// A block's comments, or every pending comment on the page.
export function ThreadSheet(props: {
  scope: { block: string } | "all"
  blocks: BlockView[]
  drafts: Drafts
  onClose: () => void
}) {
  const [closedOpen, setClosedOpen] = createSignal(false)
  const scopeBlocks = () =>
    props.scope === "all"
      ? props.blocks
      : props.blocks.filter((b) => b.id === (props.scope as { block: string }).block)
  const pending = (b: BlockView) => props.drafts.commentsFor(b.id)
  const stale = (b: BlockView, at: string) => b.changed !== null && at < b.changed
  const shown = () => scopeBlocks().filter((b) => pending(b).length > 0 || b.threads.length > 0)
  const edit = (id: string) => {
    props.onClose()
    props.drafts.startEdit(id)
  }
  const addTo = (block: string) => {
    props.onClose()
    props.drafts.startCompose(block)
  }
  return (
    <Sheet label="Comments" onClose={props.onClose}>
      <div class="flex min-h-9 items-center gap-2">
        <h3 class="min-w-0 flex-1 truncate font-serif text-heading font-medium text-foreground">
          {props.scope === "all" ? "Pending comments" : blockLabel(props.scope.block)}
        </h3>
        <button
          type="button"
          aria-label="Close"
          class="inline-flex size-11 items-center justify-center rounded-pill text-muted-foreground"
          onClick={props.onClose}
        >
          <Icon name="x" class="size-4" />
        </button>
      </div>
      <For each={shown()}>
        {(b) => (
          <section class="mt-2">
            <Show when={props.scope === "all"}>
              <p class="py-1 text-caption font-semibold text-muted-foreground">
                {blockLabel(b.id)}
              </p>
            </Show>
            <For each={pending(b)}>
              {(c) => (
                <div class="mt-2 rounded-md border border-dashed border-border-strong p-3">
                  <p class="text-caption">
                    <span class="font-semibold text-foreground">You</span>{" "}
                    <span class="text-muted-foreground">Pending</span>
                  </p>
                  <Show when={c.quote}>
                    <blockquote class="mt-1.5 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
                      {c.quote}
                    </blockquote>
                  </Show>
                  <p class="mt-1 text-body text-foreground">{c.text}</p>
                  <Pictures scope={props.drafts.workstream} names={c.images} />
                  <Show when={stale(b, c.at)}>
                    <p class="mt-2 text-caption text-destructive">
                      The block changed after you wrote this. Check it still applies.
                    </p>
                  </Show>
                  <div class="mt-2 flex gap-2">
                    <button
                      type="button"
                      class="inline-flex h-9 items-center rounded-pill border border-border-strong px-3.5 text-caption font-semibold"
                      onClick={() => edit(c.id)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="inline-flex h-9 items-center rounded-pill border border-border-strong px-3.5 text-caption font-semibold text-destructive"
                      onClick={() => props.drafts.removeComment(c.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </For>
            <For each={b.threads.filter((t) => t.status === "current")}>
              {(t) => (
                <div class="mt-2 rounded-md border border-border bg-card p-3">
                  <p class="text-caption">
                    <span class="font-semibold text-foreground">You</span>{" "}
                    <time class="text-muted-foreground tabular-nums">{clock(t.at)}</time>
                  </p>
                  <Show when={t.quote}>
                    <blockquote class="mt-1.5 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
                      {t.quote}
                    </blockquote>
                  </Show>
                  <p class="mt-1 text-body text-foreground">{t.text}</p>
                  <Pictures scope={props.drafts.workstream} names={t.images} />
                </div>
              )}
            </For>
            <Show when={b.threads.some((t) => t.status !== "current")}>
              <button
                type="button"
                aria-expanded={closedOpen()}
                class="mt-2 flex min-h-11 w-full items-center justify-between rounded-md border border-border px-3 text-caption text-muted-foreground"
                onClick={() => setClosedOpen(!closedOpen())}
              >
                Outdated and resolved · {b.threads.filter((t) => t.status !== "current").length}
                <Icon name="down" class={`size-3.5 ${closedOpen() ? "rotate-180" : ""}`} />
              </button>
              <Show when={closedOpen()}>
                <For each={b.threads.filter((t) => t.status !== "current")}>
                  {(t) => (
                    <p class="mt-1.5 px-1 text-small text-muted-foreground">
                      <span class="font-semibold text-foreground">
                        {t.status === "outdated" ? "Outdated" : "Resolved"}
                      </span>{" "}
                      {clock(t.at)} · {t.text}
                    </p>
                  )}
                </For>
              </Show>
            </Show>
            <Show when={props.scope !== "all"}>
              <button
                type="button"
                class="mt-3 inline-flex h-11 w-full items-center justify-center rounded-pill bg-primary text-ui font-semibold text-primary-foreground"
                onClick={() => addTo(b.id)}
              >
                Add a comment
              </button>
            </Show>
          </section>
        )}
      </For>
      <Show when={shown().length === 0}>
        <p class="py-4 text-small text-muted-foreground">No comments here yet.</p>
        <Show when={props.scope !== "all"}>
          <button
            type="button"
            class="mb-1 inline-flex h-11 w-full items-center justify-center rounded-pill bg-primary text-ui font-semibold text-primary-foreground"
            onClick={() => addTo((props.scope as { block: string }).block)}
          >
            Add a comment
          </button>
        </Show>
      </Show>
    </Sheet>
  )
}
