// One collapsible section: the heading with its chevron, and the body under it. A closed section
// keeps its body in the page (drafts and open questions live on) and hides all but open questions.

import type { Section } from "@status-hub/core"
import { createMemo, type JSX, onCleanup, onMount, Show } from "solid-js"
import { OPEN_SECTION } from "../reveal.ts"
import { Icon } from "./ui.tsx"
import "./Section.css"

export type SectionState = {
  closed: boolean
  comments: number
  pending: number
  updated: number
}

export type FoldSlots = {
  state: (section: Section) => SectionState
  toggle: (section: Section, shift: boolean) => void
  open: (section: Section) => void
}

export function SectionShell(props: {
  section: Section
  folds: FoldSlots
  // The heading itself, given what goes after its last word.
  heading: (chevron: JSX.Element) => JSX.Element
  children: JSX.Element
}) {
  let root!: HTMLDivElement
  let body!: HTMLDivElement
  const state = createMemo(() => props.folds.state(props.section))
  const closed = () => state().closed

  onMount(() => {
    const reveal = (e: Event) => {
      if (body.contains(e.target as Node)) props.folds.open(props.section)
    }
    root.addEventListener(OPEN_SECTION, reveal)
    onCleanup(() => root.removeEventListener(OPEN_SECTION, reveal))
  })

  // A closed section opens from anywhere on its row; links and buttons keep their own click.
  const onRow = (e: MouseEvent) => {
    if (!closed() || (e.target as Element).closest("a, button, textarea, input")) return
    props.folds.open(props.section)
  }

  const chevron = (
    <Show when={props.section.foldable}>
      <button
        type="button"
        class="md-fold"
        aria-expanded={!closed()}
        aria-label={`${closed() ? "Open" : "Collapse"} ${props.section.title}`}
        onClick={(e) => props.folds.toggle(props.section, e.shiftKey)}
      >
        <Icon name="down" class="size-4" />
      </button>
    </Show>
  )

  return (
    <div ref={root} class="md-section" data-closed={closed() ? "" : undefined}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; the chevron is the keyboard path */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the chevron is the keyboard path */}
      <div class="md-section-head" data-own-tap={closed() ? "" : undefined} onClick={onRow}>
        {props.heading(chevron)}
        <Show when={closed()}>
          <Meta state={state()} />
        </Show>
      </div>
      <div ref={body} data-section-body class="md-section-body">
        {props.children}
      </div>
    </div>
  )
}

function Meta(props: { state: SectionState }) {
  return (
    <span class="md-section-meta">
      <Show when={props.state.updated > 0}>
        <span class="inline-flex items-center gap-1.5 text-agent-ink">
          <span class="size-2 rounded-full bg-agent" aria-hidden="true" />
          {props.state.updated} updated
        </span>
      </Show>
      <Show when={props.state.comments > 0}>
        <span>
          {props.state.comments} {props.state.comments === 1 ? "comment" : "comments"}
        </span>
      </Show>
      <Show when={props.state.pending > 0}>
        <span class="rounded-pill border border-dashed border-muted-foreground px-2">
          {props.state.pending} pending
        </span>
      </Show>
    </span>
  )
}
