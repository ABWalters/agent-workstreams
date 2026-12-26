// The Finished card at the top of a finished page: the only status shown there. A ring and a check
// are drawn in once (see `.finished-mark` in theme.css), then the serif "Finished.", the one-line
// summary, and when it finished and how long it took. Reduced motion shows the mark whole.

import { finishedLine, type PlanView } from "@threadwrangler/core"
import { Show } from "solid-js"
import { PlanStrip } from "../Plan.tsx"

// The mark plays once per browser tab session for each finish, so a reload or a return is still.
function playsOnce(key: string): boolean {
  try {
    if (sessionStorage.getItem(key)) return false
    sessionStorage.setItem(key, "1")
  } catch {
    // Storage is unavailable: the mark plays each time.
  }
  return true
}

export function FinishedCard(props: {
  id: string
  summary?: string
  plan?: PlanView | null
  createdAt: string
  at: string
}) {
  const play = playsOnce(`threadwrangler:finished:${props.id}:${props.at}`)
  return (
    <section
      data-finished-card
      aria-label="Finished"
      class="finished-card rounded-xl border border-border px-5 py-6 sm:px-7"
    >
      <svg
        class={`finished-mark ${play ? "play" : ""}`}
        viewBox="0 0 56 56"
        width="56"
        height="56"
        fill="none"
        aria-hidden="true"
      >
        <circle class="halo" cx="28" cy="28" r="25" />
        <circle class="ring" cx="28" cy="28" r="25" pathLength="100" />
        <path class="tick" d="M18.5 29.5 L25 36 L37.5 21" pathLength="100" />
      </svg>
      <h2 class="mt-4 font-serif text-title font-medium tracking-tight text-foreground">
        Finished.
      </h2>
      <Show when={props.summary}>
        <p class="mt-1.5 font-serif text-lede text-muted-foreground">{props.summary}</p>
      </Show>
      <Show when={props.plan}>
        {(plan) => (
          <>
            <PlanStrip plan={plan()} class="mt-4" />
            <Show when={plan().leftOpen}>
              <p class="mt-3 text-small text-muted-foreground">{plan().leftOpen}</p>
            </Show>
          </>
        )}
      </Show>
      <p class="mt-4 text-caption text-muted-foreground tabular-nums">
        {finishedLine(props.createdAt, props.at, new Date())}
      </p>
    </section>
  )
}
