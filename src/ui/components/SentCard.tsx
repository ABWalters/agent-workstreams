// The Sent card: what you sent, while the agent has not written to the page after it. It holds the
// undo countdown (Sending…), then says the send is with the agent, or that it was not delivered.
// It leaves when the agent first writes (the receipt line replaces it). No spinner: it never claims
// the agent is working, only how long the send has been with it.

import type { BlockView, SentSend } from "@status-hub/contract"
import { agentWords, clock, items } from "@status-hub/core"
import { createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { pendingSends } from "../../shared/sent.ts"
import { keptLine, markHeld, type SentLine, sentDay, sentLines } from "../sent.ts"
import { HoldRing } from "./HoldRing.tsx"
import { Pictures } from "./Pictures.tsx"
import { SentGlyph, SentWord } from "./SentGlyph.tsx"
import { Button, Card, Icon } from "./ui.tsx"

export type SentPending = "hold" | "waiting" | "failed"

export function SentCard(props: {
  sends: SentSend[]
  blocks: BlockView[]
  phase: SentPending
  busy: boolean
  onUndo: (send: string) => void
  onRetry: () => void
  onHoldEnd: () => void
}) {
  const [now, setNow] = createSignal(Date.now())
  const pending = () => pendingSends(props.sends)
  const held = () =>
    pending()
      .filter((s) => s.state === "held")
      .at(-1)
  const noListener = () => {
    const failed = pending().filter((s) => s.state === "undelivered")
    return failed.length > 0 && failed.every((s) => s.noListener)
  }
  const lines = () => pending().flatMap((s) => sentLines(s.items, props.blocks))
  const count = () => pending().reduce((n, s) => n + s.items.length, 0)
  const since = () => pending()[0]?.sentAt ?? pending()[0]?.at ?? new Date(now()).toISOString()
  const day = () => sentDay(since(), now())
  const seconds = () => {
    const h = held()
    return h?.holdUntil ? Math.max(0, Math.ceil((Date.parse(h.holdUntil) - now()) / 1000)) : 0
  }
  const progress = () => {
    const h = held()
    if (!h?.holdUntil) return 0
    const total = Date.parse(h.holdUntil) - Date.parse(h.at)
    return total > 0 ? (Date.parse(h.holdUntil) - now()) / total : 0
  }

  onMount(() => {
    let ended = false
    const timer = setInterval(() => {
      setNow(Date.now())
      // The hold has run out on this clock; ask the hub for the send, which it makes on its timer.
      const h = held()
      if (h) markHeld(h.id)
      if (h && seconds() === 0 && !ended) {
        ended = true
        props.onHoldEnd()
      }
    }, 250)
    onCleanup(() => clearInterval(timer))
  })

  return (
    <Card id="sent" class="p-5">
      <Show when={props.phase === "hold"}>
        <div class="flex items-center gap-3">
          <HoldRing seconds={seconds()} progress={progress()} />
          <h3 class="font-serif text-heading font-medium text-foreground">
            Sending…{" "}
            <Show when={seconds() > 0}>
              <span class="text-muted-foreground">Undo for {seconds()} s.</span>
            </Show>
          </h3>
        </div>
        <Lines lines={lines()} />
        <div class="mt-4 flex items-center justify-between gap-3">
          <p class="text-small text-muted-foreground">
            {items(count())}. Nothing goes to the agent until the ring runs out.
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={!held()}
            onClick={() => {
              const h = held()
              if (h) props.onUndo(h.id)
            }}
          >
            <Icon name="undo" class="size-3.5" /> Undo
          </Button>
        </div>
      </Show>

      <Show when={props.phase === "waiting"}>
        <div class="flex items-center gap-3">
          <SentGlyph />
          <h3 class="font-serif text-heading font-medium text-foreground">
            <SentWord ids={pending().map((s) => s.id)}>{day() ? `${day()}.` : "Sent."}</SentWord>{" "}
            <span class="text-muted-foreground">{capital(agentWords(since(), now()))}.</span>
          </h3>
        </div>
        <Show when={!day()}>
          <Lines lines={lines()} />
        </Show>
        <p class="mt-3 flex items-center gap-2 text-small text-muted-foreground">
          <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
          {day()
            ? `Delivered at ${clock(since())}. The hub sees replies, not work in progress.`
            : `Delivered to the session at ${clock(since())} · no reply yet`}
        </p>
      </Show>

      <Show when={props.phase === "failed"}>
        <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <SentGlyph failed />
          <h3 class="min-w-0 font-serif text-heading font-medium text-foreground">
            Not delivered.{" "}
            <span class="text-muted-foreground">
              {noListener() ? "No agent is listening." : "No session to wake."}
            </span>
          </h3>
        </div>
        <Lines lines={lines()} />
        <div class="mt-4 flex items-center justify-between gap-3">
          <p class="text-small text-muted-foreground">
            {keptLine(count())}
            {noListener() ? " It is delivered when an agent subscribes." : ""}
          </p>
          <Button variant="agent" size="sm" disabled={props.busy} onClick={() => props.onRetry()}>
            Try again
          </Button>
        </div>
      </Show>
    </Card>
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
              <Pictures scope={line.workstream ?? null} names={line.images} />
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
