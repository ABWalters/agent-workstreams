// The proposed plan (C7, lines variant): one line per step, its owner and time on the right, and a
// circle to leave a step out. Leaving a step out is a draft until the page's one Send; a step the
// server already holds as left out stays struck through. Read-only where there are no actions.

import type { BlockView } from "@threadwrangler/contract"
import { For, Show } from "solid-js"
import type { Actions } from "../actions.ts"

export function Steps(props: { block: BlockView; actions?: Actions }) {
  const steps = () => props.block.steps ?? []
  const outOf = (id: string, stored: boolean) =>
    stored || (props.actions?.leftOut?.(props.block, id) ?? false)
  const left = () => steps().filter((s) => outOf(s.id, s.out)).length
  const summary = () => {
    const kept = steps().length - left()
    const base = `${kept} of ${steps().length} ${steps().length === 1 ? "step" : "steps"}`
    return left() > 0 ? `${base} · ${left()} left out` : base
  }
  return (
    <section
      aria-label="Proposed next steps"
      class="rounded-lg border border-border bg-card px-4 py-3.5"
    >
      <div class="flex items-center gap-2 text-caption text-muted-foreground">
        <span class="size-2 rounded-full bg-agent" aria-hidden="true" />
        Proposed next steps
      </div>
      <ol class="mt-2 flex flex-col">
        <For each={steps()}>
          {(step) => {
            const out = () => outOf(step.id, step.out)
            const locked = () => step.out || !props.actions?.toggleLeave
            const you = () => step.owner?.toLowerCase() === "you"
            return (
              <li class="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0">
                <button
                  type="button"
                  aria-pressed={!out()}
                  aria-label={out() ? `Put back: ${step.text}` : `Leave out: ${step.text}`}
                  disabled={locked()}
                  onClick={() => props.actions?.toggleLeave?.(props.block, step.id)}
                  class={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                    out()
                      ? "border-border-strong bg-card text-transparent"
                      : "border-foreground bg-foreground text-background"
                  } disabled:cursor-default`}
                >
                  <svg viewBox="0 0 12 12" class="size-3" aria-hidden="true">
                    <path
                      d="M2.5 6.2 5 8.5 9.5 3.8"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>
                <span
                  class={`min-w-0 flex-1 truncate text-ui ${
                    out() ? "text-muted-foreground line-through" : "text-foreground"
                  }`}
                >
                  {step.text}
                </span>
                <Show when={step.owner || step.when}>
                  <span
                    class={`shrink-0 whitespace-nowrap text-caption ${
                      you() ? "font-semibold text-agent-ink" : "text-muted-foreground"
                    }`}
                  >
                    {[step.owner, step.when].filter(Boolean).join(" · ")}
                  </span>
                </Show>
              </li>
            )
          }}
        </For>
      </ol>
      <p class="mt-2.5 text-caption text-muted-foreground">{summary()}</p>
    </section>
  )
}
