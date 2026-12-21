// The fold: a page's blocks sit under one rule and pill, and collapse out of the way until opened.
// Collapsed, the blocks are inert and hidden; the pill opens them in place. The pill is the same
// as Updates' "Show N earlier". Used under the Sent card and under a Finished card.
import type { ParentProps } from "solid-js"
import { Icon } from "./ui.tsx"

export function FoldRow(props: {
  open: boolean
  count: number
  label: string
  when?: string
  onToggle: () => void
}) {
  return (
    <div class="flex items-center gap-2.5">
      <button
        type="button"
        aria-expanded={props.open}
        onClick={props.onToggle}
        class="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-pill border border-border-strong bg-card px-3 text-caption text-foreground"
      >
        {props.open
          ? `Hide ${props.label}`
          : `Show ${props.label} · ${props.count} ${props.count === 1 ? "block" : "blocks"}`}
        <Icon name="down" class={`size-3.5 ${props.open ? "rotate-180" : ""}`} />
      </button>
      <span class="h-px flex-1 bg-border" aria-hidden="true" />
      {props.when ? (
        <span class="shrink-0 text-caption text-muted-foreground tabular-nums">{props.when}</span>
      ) : null}
    </div>
  )
}

// The blocks under the fold. Height eases open (see `.fold-body` in theme.css); reduced motion
// shows the change at once.
export function FoldBody(props: ParentProps<{ open: boolean }>) {
  return (
    <div
      class={`fold-body ${props.open ? "open" : ""}`}
      inert={!props.open}
      aria-hidden={!props.open}
    >
      <div class="fold-inner">{props.children}</div>
    </div>
  )
}
