// The next-thread prompt: the clear way on from a page. When another thread is queued it is
// a cobalt action (cobalt is the colour of what needs you), with a count badge and its first
// question. When nothing else needs you it says so and offers Back to Home. Used under the reply
// box, on the Sent card after a send, and in the D1 panel.

import type { NextThread } from "@threadwrangler/core"
import { Show } from "solid-js"
import { homeHref, pageHref } from "../panel.ts"
import { Icon } from "./ui.tsx"

export function NextPrompt(props: {
  next: NextThread | null
  // True when this page has nothing open, so "All clear" is true of the page as well.
  pageClear: boolean
}) {
  return (
    <Show
      when={props.next}
      fallback={
        <Show when={props.pageClear}>
          <AllClear />
        </Show>
      }
    >
      {(next) => <NextAction next={next()} />}
    </Show>
  )
}

function NextAction(props: { next: NextThread }) {
  const plural = () => (props.next.needs === 1 ? "needs" : "need")
  return (
    <a
      href={pageHref(props.next.id)}
      title="Next (Shift+N)"
      aria-label={
        props.next.needs > 0
          ? `Next: ${props.next.title}, ${props.next.needs} ${plural()} you`
          : `Next: ${props.next.title}`
      }
      class="flex min-h-11 w-full items-center gap-3 rounded-lg bg-agent px-4 py-2.5 text-agent-foreground no-underline transition-opacity hover:opacity-90"
    >
      <Show when={props.next.needs > 0}>
        <span
          class="inline-flex min-w-7 shrink-0 items-center justify-center rounded-pill bg-agent-foreground px-2 py-0.5 text-caption font-semibold tabular-nums text-agent"
          aria-hidden="true"
        >
          {props.next.needs}
        </span>
      </Show>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-ui font-semibold">Next: {props.next.title}</span>
        <Show when={props.next.question}>
          {(question) => <span class="block truncate text-small opacity-90">{question()}</span>}
        </Show>
      </span>
      <Show when={props.next.needs > 0}>
        <span class="hidden shrink-0 text-caption opacity-90 sm:inline">
          {props.next.needs} {plural()} you
        </span>
      </Show>
      <Icon name="chev" class="size-4 shrink-0" />
    </a>
  )
}

function AllClear() {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
      <p class="text-ui">
        <span class="font-semibold text-foreground">All clear.</span>{" "}
        <span class="text-muted-foreground">Nothing else needs you.</span>
      </p>
      <a
        href={homeHref()}
        class="inline-flex min-h-11 items-center rounded-pill border border-border-strong bg-secondary px-4 text-ui font-semibold text-secondary-foreground no-underline hover:bg-accent"
      >
        Back to Home
      </a>
    </div>
  )
}
