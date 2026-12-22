// GitHub-style comments under a block: the box that opens from the gutter or a text selection, the
// pending comments held as drafts (dashed), and the sent thread with the server's own record.

import type { Thread } from "@status-hub/contract"
import { createSignal, For, Show } from "solid-js"
import { anchorLabel } from "../../shared/anchor.ts"
import type { CommentDraft } from "../drafts.ts"
import { Composer } from "./Composer.tsx"
import { Pictures } from "./Pictures.tsx"
import { clock } from "./Updates.tsx"
import { Button, Icon } from "./ui.tsx"

// Names the code or diff line a comment is on, above its quote.
function Where(props: { anchor?: string }) {
  return (
    <Show when={props.anchor}>
      <p class="mb-1 font-mono text-caption text-muted-foreground">
        {anchorLabel(props.anchor ?? "")}
      </p>
    </Show>
  )
}

export function ComposeBox(props: {
  quote?: string
  anchor?: string
  text: string
  onText: (t: string) => void
  images: string[]
  onImages: (names: string[]) => void
  // The workstream the pictures are uploaded to.
  scope: string
  editing?: boolean
  onCancel: () => void
  onAdd: () => void
}) {
  return (
    <Composer
      label="Comment on this block"
      placeholder="Comment on this block…"
      rows={2}
      autofocus
      scope={props.scope}
      text={props.text}
      onText={props.onText}
      images={props.images}
      onImages={props.onImages}
      onSubmit={props.onAdd}
      header={
        <>
          <Where anchor={props.anchor} />
          <Show when={props.quote}>
            <blockquote class="mb-1 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
              {props.quote}
            </blockquote>
          </Show>
        </>
      }
      notice={<p class="mt-1 text-caption text-muted-foreground">Held until you send</p>}
      secondary={
        <button
          type="button"
          class="inline-flex h-11 shrink-0 items-center rounded-pill px-3 text-small font-semibold text-muted-foreground cursor-pointer hover:text-foreground"
          onClick={props.onCancel}
        >
          Cancel
        </button>
      }
      primary={{
        label: props.editing ? "Save comment" : "Add comment",
        tone: "ink",
        disabled: props.text.trim() === "" && props.images.length === 0,
        onClick: props.onAdd,
      }}
    />
  )
}

export function PendingComment(props: {
  comment: CommentDraft
  stale: boolean
  scope: string
  // Opens the comment box on this comment.
  onEdit: () => void
  onRemove: () => void
}) {
  return (
    <div class="rounded-md border border-dashed border-border-strong p-3">
      <div class="flex items-center gap-2 text-caption">
        <span class="font-semibold text-foreground">You</span>
        <span class="inline-flex h-5 items-center rounded-pill border border-dashed border-border-strong bg-muted px-2 text-caption text-muted-foreground">
          Pending
        </span>
        <span class="ml-auto flex items-center gap-1 text-muted-foreground">
          <button type="button" aria-label="Edit comment" onClick={props.onEdit}>
            <Icon name="edit" class="size-3.5" />
          </button>
          <button type="button" aria-label="Remove comment" onClick={props.onRemove}>
            <Icon name="x" class="size-3.5" />
          </button>
        </span>
      </div>
      <Show when={props.comment.anchor}>
        <p class="mt-2 font-mono text-caption text-muted-foreground">
          {anchorLabel(props.comment.anchor ?? "")}
        </p>
      </Show>
      <Show when={props.comment.quote}>
        <blockquote class="mt-2 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
          {props.comment.quote}
        </blockquote>
      </Show>
      <Show when={props.comment.text}>
        <p class="mt-1 text-body text-foreground">{props.comment.text}</p>
      </Show>
      <Pictures scope={props.scope} names={props.comment.images} />
      <Show when={props.stale}>
        <p class="mt-2 text-caption text-destructive">
          The block changed after you wrote this. Check it still applies.
        </p>
      </Show>
    </div>
  )
}

export function SentThread(props: { items: Thread[]; scope?: string }) {
  const current = () => props.items.filter((t) => t.status === "current")
  const closed = () => props.items.filter((t) => t.status !== "current")
  return (
    <>
      <Show when={current().length > 0}>
        <div class="overflow-hidden rounded-md border border-border bg-card">
          <For each={current()}>
            {(item, i) => (
              <div class={`px-3 py-2.5 ${i() > 0 ? "border-t border-border" : ""}`}>
                <div class="flex items-center gap-2 text-caption">
                  <span class="font-semibold text-foreground">You</span>
                  <time class="text-muted-foreground tabular-nums">{clock(item.at)}</time>
                </div>
                <Show when={item.anchor}>
                  <p class="mt-1.5 font-mono text-caption text-muted-foreground">
                    {anchorLabel(item.anchor ?? "")}
                  </p>
                </Show>
                <Show when={item.quote}>
                  <blockquote class="mt-1.5 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
                    {item.quote}
                  </blockquote>
                </Show>
                <Show when={item.text}>
                  <p class="mt-1 text-body text-foreground">{item.text}</p>
                </Show>
                <Show when={props.scope}>
                  {(scope) => <Pictures scope={scope()} names={item.images} />}
                </Show>
              </div>
            )}
          </For>
          <div class="flex items-center gap-2 border-t border-border bg-background px-3 py-2 text-small text-muted-foreground">
            Sent to the agent
          </div>
        </div>
      </Show>
      <For each={closed()}>
        {(item) => (
          <details class="rounded-md border border-border bg-card text-small">
            <summary class="cursor-pointer px-3 py-2 text-caption text-muted-foreground">
              <span class="font-semibold text-foreground">
                {item.status === "outdated" ? "Outdated" : "Resolved"}
              </span>{" "}
              comment from {clock(item.at)}
            </summary>
            <div class="border-t border-border px-3 py-2.5">
              <Show when={item.quote}>
                <blockquote class="mb-1.5 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
                  {item.quote}
                </blockquote>
              </Show>
              <p class="text-body text-muted-foreground">{item.text}</p>
            </div>
          </details>
        )}
      </For>
    </>
  )
}
