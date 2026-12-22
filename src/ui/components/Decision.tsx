// A settled question (C19): the Ask's answer as the headline, who settled it and when, why, and
// where it is acted on. Superseded decisions are struck through and link to the newer one. Several
// on one page render as the compact <Decisions> list. State follows the attributes: supersededBy
// is superseded, actedOn is acted on, neither is still with the agent.

import type { TreeNode } from "@status-hub/contract"
import { For, type JSX, Show } from "solid-js"
import { safeHref } from "../../shared/links.ts"
import { Icon } from "./ui.tsx"

export type DecisionState = "agent" | "acted" | "superseded"

export type DecisionProps = {
  question: string
  by: string
  at: string
  reason?: string
  actedOn?: string
  supersededBy?: string
}

export function decisionState(d: DecisionProps): DecisionState {
  if (d.supersededBy) return "superseded"
  return d.actedOn ? "acted" : "agent"
}

export function Decision(props: DecisionProps & { children?: JSX.Element }) {
  const state = () => decisionState(props)
  const at = () => clockOf(props.at)
  return (
    <section
      class={`relative rounded-lg border pl-7 pr-5 py-4 ${
        state() === "superseded"
          ? "border-transparent bg-transparent"
          : "border-border bg-card shadow-card"
      }`}
      aria-label={`Decision: ${props.question}`}
    >
      <span
        aria-hidden="true"
        class={`absolute top-4 bottom-4 left-2.5 w-1 rounded-full ${BAR[state()]}`}
      />
      <p class="flex items-center gap-2.5 text-small text-muted-foreground">
        <span class="inline-flex items-center gap-1 font-semibold text-foreground">
          <Icon name="check" class="size-3.5" />
          Decided
        </span>
        {props.question}
      </p>
      <div
        class={`mt-1.5 text-strong font-medium text-foreground ${
          state() === "superseded" ? "text-muted-foreground line-through decoration-1" : ""
        }`}
      >
        {props.children}
      </div>
      <Show when={props.reason}>
        <p class="mt-1 text-body text-muted-foreground">{props.reason}</p>
      </Show>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <span class="text-small text-muted-foreground">
          <b class="font-semibold text-foreground">{props.by}</b> ·{" "}
          <span class="tabular-nums">{at()}</span>
        </span>
        <Chip d={props} state={state()} />
      </div>
    </section>
  )
}

const BAR: Record<DecisionState, string> = {
  agent: "bg-agent",
  acted: "bg-tone-done-bar",
  superseded: "bg-border-strong",
}

function Chip(props: { d: DecisionProps; state: DecisionState }) {
  return (
    <Show
      when={props.state !== "agent"}
      fallback={
        <span class="inline-flex h-6 items-center gap-1.5 rounded-pill bg-agent-soft px-2.5 text-caption text-agent-ink">
          <Icon name="agent" class="size-3.5" />
          With agent · not acted on yet
        </span>
      }
    >
      <Show
        when={props.state === "acted"}
        fallback={
          <span class="inline-flex h-6 items-center gap-1.5 rounded-pill bg-muted px-2.5 text-caption text-muted-foreground">
            <Icon name="supersede" class="size-3.5" />
            Superseded by{" "}
            <a class="text-foreground underline" href={`#block-${props.d.supersededBy}`}>
              {props.d.supersededBy}
            </a>
          </span>
        }
      >
        <span class="inline-flex h-6 items-center gap-1.5 rounded-pill bg-tone-done px-2.5 text-caption text-foreground">
          <Icon name="done" class="size-3.5" />
          Acted on ·{" "}
          <Show when={safeHref(props.d.actedOn)}>
            {(href) => (
              <a class="inline-flex items-center gap-0.5 text-foreground underline" href={href()}>
                Open <Icon name="link" class="size-3" />
              </a>
            )}
          </Show>
        </span>
      </Show>
    </Show>
  )
}

// The compact list: one row per Decision, with its state glyph and a one-line question.
export function Decisions(props: { node: TreeNode }) {
  // Consecutive Decision lines parse inside a paragraph, so look one level in.
  const items = () =>
    (props.node.children ?? [])
      .flatMap((c) => (c.type === "paragraph" ? (c.children ?? []) : [c]))
      .filter((c) => c.name === "Decision")
      .map(toProps)
  return (
    <section class="rounded-lg border border-border bg-card px-4 py-3 shadow-card">
      <p class="mb-2 flex items-center gap-2 text-small font-semibold text-foreground">
        Decisions on this page
        <span class="ml-auto tabular-nums text-muted-foreground">{items().length}</span>
      </p>
      <ol class="flex flex-col">
        <For each={items()}>
          {(d) => (
            <li class="border-t border-border py-2 first:border-t-0">
              <div class="flex items-center gap-2.5">
                <span
                  class={`min-w-0 flex-1 truncate font-serif text-ui font-medium ${
                    decisionState(d) === "superseded"
                      ? "text-muted-foreground line-through"
                      : "text-foreground"
                  }`}
                >
                  {d.answer}
                </span>
                <span class={GLYPH_TONE[decisionState(d)]} title={GLYPH_WORD[decisionState(d)]}>
                  <Icon name={GLYPH[decisionState(d)]} class="size-4" />
                </span>
              </div>
              <p class="truncate text-caption text-muted-foreground">
                {d.question} · {d.by} {clockOf(d.at)}
              </p>
            </li>
          )}
        </For>
      </ol>
    </section>
  )
}

const GLYPH = { agent: "agent", acted: "done", superseded: "supersede" } as const
const GLYPH_TONE: Record<DecisionState, string> = {
  agent: "text-agent",
  acted: "text-state-active",
  superseded: "text-muted-foreground",
}
const GLYPH_WORD: Record<DecisionState, string> = {
  agent: "With agent",
  acted: "Acted on",
  superseded: "Superseded",
}

// Tree attributes and the answer text of one Decision node, for the compact list.
function toProps(node: TreeNode): DecisionProps & { answer: string } {
  const attr = (name: string) => node.attributes?.find((a) => a.name === name)?.value ?? undefined
  return {
    question: attr("question") ?? "",
    by: attr("by") ?? "",
    at: attr("at") ?? "",
    reason: attr("reason") ?? undefined,
    actedOn: attr("actedOn") ?? undefined,
    supersededBy: attr("supersededBy") ?? undefined,
    answer: textOf(node),
  }
}

export function textOf(node: TreeNode): string {
  if (node.type === "text") return String(node.value ?? "")
  return (node.children ?? []).map(textOf).join("")
}

function clockOf(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}
