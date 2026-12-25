// The Sent card: what you sent, while the agent has not written to the page after it. It says Sent
// at once (Undo is in the snackbar), or that the send has not got through.
// It leaves when the agent first writes (the receipt line replaces it). No spinner: it never claims
// the agent is working, only how long the send has been with it.

import type { BlockView, SentSend } from "@threadwrangler/contract"
import { onlyNoListener, onlyUnread, pendingSends } from "@threadwrangler/contract"
import {
  agentWords,
  clock,
  items,
  keptLine,
  type Retrying,
  retryLabel,
  retryOutcome,
  type SentLine,
  sentDay,
  sentLines,
} from "@threadwrangler/core"
import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { markHeld } from "../sent.ts"
import { Pictures } from "./Pictures.tsx"
import { SentGlyph, SentWord } from "./SentGlyph.tsx"
import { Button, Card, Icon } from "./ui.tsx"

export type SentPending = "hold" | "waiting" | "failed"

export function SentCard(props: {
  sends: SentSend[]
  blocks: BlockView[]
  phase: SentPending
  retry: Retrying
  error: string | null
  onRetry: () => void
  // Takes back a send that never reached the hub.
  onEdit: (send: string) => void
}) {
  const [now, setNow] = createSignal(Date.now())
  const pending = () => pendingSends(props.sends)
  const held = () =>
    pending()
      .filter((s) => s.state === "held")
      .at(-1)
  const noListener = () => onlyNoListener(props.sends)
  const why = () => {
    if (onlyUnread(props.sends)) return "No agent has read it."
    return noListener() ? "No agent is listening." : "No session to wake."
  }
  const lines = () => pending().flatMap((s) => sentLines(s.items, props.blocks))
  const count = () => pending().reduce((n, s) => n + s.items.length, 0)
  const since = () => pending()[0]?.sentAt ?? pending()[0]?.at ?? new Date(now()).toISOString()
  const day = () => sentDay(since(), now())
  const unsent = () => pending().find((s) => s.unsent)

  createEffect(() => {
    const send = held()
    if (send) markHeld(send.id)
  })
  // The heading says the day once an hour has passed.
  onMount(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    onCleanup(() => clearInterval(timer))
  })

  return (
    <Card id="sent" class="p-5">
      <Show when={unsent()}>
        <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <SentGlyph failed />
          <h3 class="min-w-0 font-serif text-heading font-medium text-foreground">
            Not sent yet. <span class="text-muted-foreground">No connection.</span>
          </h3>
        </div>
        <Lines lines={lines()} />
        <p class="mt-3 text-small text-muted-foreground">
          It goes by itself when you are back online.
        </p>
        <Tried text={retryOutcome(props.retry, "sent", props.error)} />
        <div class="mt-3 flex gap-2">
          <Button
            variant="agent"
            size="sm"
            disabled={props.retry.busy}
            onClick={() => props.onRetry()}
          >
            {retryLabel(props.retry.busy, "Try now")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const send = unsent()
              if (send) props.onEdit(send.id)
            }}
          >
            Edit
          </Button>
        </div>
      </Show>

      <Show when={!unsent() && props.phase !== "failed"}>
        <div class="flex items-center gap-3">
          <SentGlyph />
          <h3 class="font-serif text-heading font-medium text-foreground">
            <SentWord ids={pending().map((s) => s.id)}>{day() ? `${day()}.` : "Sent."}</SentWord>{" "}
            <span class="text-muted-foreground">
              {held() ? "With the agent" : capital(agentWords(since(), now()))}.
            </span>
          </h3>
        </div>
        <Show when={!day()}>
          <Lines lines={lines()} />
        </Show>
        <p class="mt-3 flex items-center gap-2 text-small text-muted-foreground">
          <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
          {held()
            ? `Sent at ${clock(since())}`
            : day()
              ? `Delivered at ${clock(since())}. The server sees replies, not work in progress.`
              : `Delivered to the session at ${clock(since())} · no reply yet`}
        </p>
      </Show>

      <Show when={!unsent() && props.phase === "failed"}>
        <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <SentGlyph failed />
          <h3 class="min-w-0 font-serif text-heading font-medium text-foreground">
            {onlyUnread(props.sends) ? "Not read yet." : "Not delivered."}{" "}
            <span class="text-muted-foreground">{why()}</span>
          </h3>
        </div>
        <Lines lines={lines()} />
        <Tried
          text={retryOutcome(
            props.retry,
            onlyUnread(props.sends) ? "read" : "delivered",
            props.error,
          )}
        />
        <div class="mt-4 flex items-center justify-between gap-3">
          <p class="text-small text-muted-foreground">
            {keptLine(count())}
            {noListener() ? " It is delivered when an agent subscribes." : ""}
          </p>
          <Show when={!noListener()}>
            <Button
              variant="agent"
              size="sm"
              disabled={props.retry.busy}
              onClick={() => props.onRetry()}
            >
              {retryLabel(props.retry.busy, "Try again")}
            </Button>
          </Show>
        </div>
      </Show>
    </Card>
  )
}

// What the last Retry came to. Announced, as the button's own words change back.
export function Tried(props: { text: string | null }) {
  return (
    <p role="status" class="mt-2 text-small text-foreground empty:hidden">
      {props.text}
    </p>
  )
}

// The one-line receipt that replaces the card once the agent has written after the send.
export function SentReceipt(props: { send: SentSend }) {
  return (
    <p id="sent" class="flex items-center gap-2 text-small text-muted-foreground">
      <Icon name="check" class="check-draw size-3.5 text-tone-done-bar" />
      You sent {items(props.send.items.length)} at {clock(props.send.sentAt ?? props.send.at)} · the
      agent replied at {clock(props.send.ackedAt ?? props.send.at)}
    </p>
  )
}

function Lines(props: { lines: SentLine[] }) {
  return (
    <ul class="mt-4 border-t border-border">
      <For each={props.lines}>
        {(line) => (
          <li class="flex gap-3 border-b border-border py-2 text-small">
            <span class="w-16 shrink-0 text-caption text-muted-foreground">{line.label}</span>
            <span class="min-w-0 text-foreground">
              {line.text}
              <Pictures scope={line.thread ?? null} names={line.images} />
            </span>
          </li>
        )}
      </For>
    </ul>
  )
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
