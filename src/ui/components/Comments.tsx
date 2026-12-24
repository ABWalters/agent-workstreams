// A block's discussion: the comment box, the pending comments held as drafts (dashed), and the sent
// comments with their replies. The popover shows these; an archive shows the comments alone.

import type { Comment, CommentMessage } from "@threadwrangler/contract"
import { anchorLabel } from "@threadwrangler/contract"
import { composeWords } from "@threadwrangler/core"
import { createSignal, For, type JSX, Show } from "solid-js"
import type { CommentDraft } from "../drafts.ts"
import { Composer } from "./Composer.tsx"
import { Pictures } from "./Pictures.tsx"
import { clock } from "./Updates.tsx"
import { Icon } from "./ui.tsx"

const PILL =
  "inline-flex h-9 cursor-pointer items-center rounded-pill px-3 text-caption font-semibold text-foreground hover:bg-muted pointer-coarse:h-11"

function Context(props: { anchor?: string; quote?: string }) {
  return (
    <>
      <Show when={props.anchor}>
        <p class="mb-1 font-mono text-caption text-muted-foreground">
          {anchorLabel(props.anchor ?? "")}
        </p>
      </Show>
      <Show when={props.quote}>
        <blockquote class="mb-1 border-l-2 border-agent pl-2.5 font-serif text-body italic text-muted-foreground">
          {props.quote}
        </blockquote>
      </Show>
    </>
  )
}

export function ComposeBox(props: {
  quote?: string
  anchor?: string
  replyTo?: string
  editing?: boolean
  // The kind of piece being commented on, for the words.
  kind?: string
  text: string
  onText: (t: string) => void
  images: string[]
  onImages: (names: string[]) => void
  // The thread the pictures are uploaded to.
  scope: string
  onCancel: () => void
  onAdd: () => void
}) {
  const words = () =>
    composeWords(
      { quote: props.quote, replyTo: props.replyTo, editing: props.editing ? "yes" : undefined },
      props.kind,
    )
  return (
    <Composer
      label={words().placeholder.replace("…", "")}
      placeholder={words().placeholder}
      rows={2}
      autofocus
      bare
      scope={props.scope}
      text={props.text}
      onText={props.onText}
      images={props.images}
      onImages={props.onImages}
      onSubmit={props.onAdd}
      header={<Context anchor={props.anchor} quote={props.quote} />}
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
        label: words().action,
        tone: "ink",
        disabled: props.text.trim() === "" && props.images.length === 0,
        onClick: props.onAdd,
      }}
    />
  )
}

function Message(props: {
  who: "You" | "Agent"
  time?: string
  text: string
  images?: string[]
  scope?: string
  tools?: JSX.Element
  children?: JSX.Element
}) {
  return (
    <div class="px-3 py-2.5">
      <div class="flex items-center gap-2 text-caption">
        <span
          class={`font-semibold ${props.who === "Agent" ? "text-agent-ink" : "text-foreground"}`}
        >
          {props.who}
        </span>
        <Show
          when={props.time}
          fallback={
            <span class="inline-flex h-5 items-center rounded-pill border border-dashed border-border-strong bg-muted px-2 text-muted-foreground">
              Pending
            </span>
          }
        >
          <time class="text-muted-foreground tabular-nums">{props.time}</time>
        </Show>
        <span class="ml-auto flex items-center text-muted-foreground">{props.tools}</span>
      </div>
      {props.children}
      <Show when={props.text}>
        <p class="mt-1 whitespace-pre-wrap text-body text-foreground">{props.text}</p>
      </Show>
      <Show when={props.scope}>{(scope) => <Pictures scope={scope()} names={props.images} />}</Show>
    </div>
  )
}

export function PendingComment(props: {
  comment: CommentDraft
  stale: boolean
  scope: string
  onEdit: () => void
  onRemove: () => void
}) {
  const tool = (label: string, icon: "edit" | "x", run: () => void) => (
    <button
      type="button"
      aria-label={label}
      class="flex size-8 cursor-pointer items-center justify-center hover:text-foreground pointer-coarse:size-11"
      onClick={run}
    >
      <Icon name={icon} class="size-3.5" />
    </button>
  )
  return (
    <div data-pending class="border-t border-dashed border-border-strong first:border-t-0">
      <Message
        who="You"
        text={props.comment.text}
        images={props.comment.images}
        scope={props.scope}
        tools={
          <>
            {tool("Edit comment", "edit", props.onEdit)}
            {tool("Remove comment", "x", props.onRemove)}
          </>
        }
      >
        <Context anchor={props.comment.anchor} quote={props.comment.quote} />
      </Message>
      <Show when={props.stale}>
        <p class="px-3 pb-2 text-caption text-destructive">
          The block changed after you wrote this. Check it still applies.
        </p>
      </Show>
    </div>
  )
}

// What can be done with a comment; absent on a read-only page or an archive.
export type CommentActs = {
  reply: (comment: Comment) => void
  resolve: (comment: Comment, resolved: boolean) => void
}

export function CommentEntry(props: {
  comment: Comment
  scope?: string
  acts?: CommentActs
  // Replies of the user's not yet sent, and the box for one being written.
  children?: JSX.Element
}) {
  const resolved = () => props.comment.status === "resolved"
  const [unfolded, setUnfolded] = createSignal(false)
  const closed = () => resolved() && !unfolded()
  const message = (m: CommentMessage) => (
    <div class="border-t border-border">
      <Message
        who={m.by === "agent" ? "Agent" : "You"}
        time={clock(m.at)}
        text={m.text}
        images={m.images}
        scope={props.scope}
      />
    </div>
  )
  return (
    <div data-comment={props.comment.id} data-status={props.comment.status}>
      <Show
        when={!closed()}
        fallback={
          <button
            type="button"
            aria-expanded="false"
            class="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 text-left text-small text-muted-foreground"
            onClick={() => setUnfolded(true)}
          >
            <span class="font-semibold text-foreground">Resolved</span>
            <span class="min-w-0 flex-1 truncate">{props.comment.text}</span>
          </button>
        }
      >
        <Message
          who="You"
          time={clock(props.comment.at)}
          text={props.comment.text}
          images={props.comment.images}
          scope={props.scope}
        >
          <Context anchor={props.comment.anchor} quote={props.comment.quote} />
        </Message>
        <For each={props.comment.replies}>{message}</For>
        {props.children}
        <div class="flex items-center gap-1 px-1 pb-1">
          <span class="min-w-0 flex-1 px-2 text-caption text-muted-foreground">
            {props.comment.status === "outdated"
              ? "Outdated: the block changed"
              : resolved()
                ? "Resolved"
                : ""}
          </span>
          <Show when={props.acts}>
            {(acts) => (
              <>
                <button
                  type="button"
                  class={PILL}
                  onClick={() => acts().resolve(props.comment, !resolved())}
                >
                  {resolved() ? "Reopen" : "Resolve"}
                </button>
                <button type="button" class={PILL} onClick={() => acts().reply(props.comment)}>
                  Reply
                </button>
              </>
            )}
          </Show>
        </div>
      </Show>
    </div>
  )
}
