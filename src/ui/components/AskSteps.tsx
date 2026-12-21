// The step strip of an Asks group: a numbered circle per question and, on the page, a Review pill.
// It is a tablist with one tab stop; the arrow keys are handled by AskStack. A step says its state in
// words (aria-label) and by its mark, so colour is never the only cue.
import { createEffect, For, on } from "solid-js"
import type { StepState } from "../ask-stack.ts"
import { Icon } from "./ui.tsx"

export type Step = {
  id: string
  number: number
  review: boolean
  state: StepState
  changed: boolean
  label: string
}

export const tabId = (block: string, step: string) => `ask-tab-${block}-${step}`
export const panelId = (block: string) => `ask-panel-${block}`

const MARK: Record<StepState, string> = {
  open: "border-border-strong bg-card text-muted-foreground",
  drafted: "border-transparent bg-muted text-foreground",
  sent: "border-foreground bg-card text-foreground",
}

export function AskSteps(props: {
  blockId: string
  steps: Step[]
  current: string
  onPick: (id: string) => void
}) {
  let strip: HTMLDivElement | undefined
  // The current step stays in view on a long group, centred. Reduced motion jumps instead.
  createEffect(
    on(
      () => props.current,
      () => {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        strip?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({
          inline: "center",
          block: "nearest",
          behavior: reduce ? "auto" : "smooth",
        })
      },
      { defer: true },
    ),
  )
  return (
    <div
      ref={strip}
      role="tablist"
      aria-label="Questions"
      class="mt-3 flex items-center gap-1 overflow-x-auto"
    >
      <For each={props.steps}>
        {(step) => {
          const current = () => props.current === step.id
          return (
            <button
              type="button"
              role="tab"
              id={tabId(props.blockId, step.id)}
              aria-controls={panelId(props.blockId)}
              aria-selected={current()}
              aria-label={step.label}
              tabIndex={current() ? 0 : -1}
              data-step={step.id}
              data-state={step.state}
              data-changed={step.changed ? "" : undefined}
              onClick={() => props.onPick(step.id)}
              class={`relative flex h-10 min-w-9 shrink-0 items-center justify-center rounded-md ${step.review ? "px-2.5" : "w-9"}`}
            >
              {step.review ? (
                <span
                  class={`inline-flex h-6 items-center rounded-pill border px-2.5 text-caption font-medium ${current() ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-card text-foreground"}`}
                >
                  Review
                </span>
              ) : (
                <span
                  class={`flex size-6.5 items-center justify-center rounded-full border text-caption font-semibold tabular-nums ${current() ? "border-primary bg-primary text-primary-foreground" : MARK[step.state]}`}
                >
                  {step.state !== "open" && !current() ? (
                    <Icon name="check" class="size-3.5" />
                  ) : (
                    step.number
                  )}
                </span>
              )}
              {step.changed ? (
                <span
                  aria-hidden="true"
                  class="absolute right-1 top-1 size-2 rounded-full bg-agent"
                />
              ) : null}
              {current() ? (
                <span
                  aria-hidden="true"
                  class="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full bg-foreground"
                />
              ) : null}
            </button>
          )
        }}
      </For>
    </div>
  )
}
