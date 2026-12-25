// Requirements set as type: rules as headlines, scenarios under them, Given/When/Then in a quiet
// column. From three rules on, a scenario folds to its name and outcome
// (docs/design/2026-12-25-requirements).
import type { TreeNode } from "@threadwrangler/contract"
import {
  type BlockPart,
  requirementsOf,
  type Scenario,
  scenarioSection,
  startsGroup,
} from "@threadwrangler/core"
import { createMemo, createSignal, For, type JSX, Show } from "solid-js"
import { foldsFor } from "../folds.ts"
import { PartShell, type PartSlots } from "./Part.tsx"
import type { FoldSlots } from "./Section.tsx"
import { Icon } from "./ui.tsx"
import "./Requirements.css"

type Props = {
  node: TreeNode
  thread: string
  block: string
  parts?: PartSlots
  // Absent on cards: nothing is remembered there.
  folds?: FoldSlots
  // Draws the words of a line.
  words: (node: TreeNode) => JSX.Element
}

export function Requirements(props: Props) {
  const model = createMemo(() => requirementsOf(props.node))
  const partsIn = (node: TreeNode): BlockPart[] => {
    const own = props.parts?.map.get(node)
    return [...(own ? [own] : []), ...(node.children ?? []).flatMap(partsIn)]
  }

  // Which scenarios the reader opened: the thread's fold store, where an entry means open.
  const [local, setLocal] = createSignal<string[]>([])
  const store = () => (props.folds ? foldsFor(props.thread) : undefined)
  const id = (s: Scenario) => `${props.block}/${s.key}`
  const chosen = (s: Scenario) => (store() ? !!store()?.get(id(s)) : local().includes(id(s)))
  // A scenario being commented on, or one with changes marked, stays open.
  const held = (s: Scenario) =>
    s.changed || partsIn(s.node).some((part) => props.parts?.targeted(part))
  const isOpen = (s: Scenario) => chosen(s) || held(s)
  const set = (list: Scenario[], open: boolean) => {
    const found = store()
    if (found) {
      found.set(
        list.map((s) => ({ id: id(s), hashes: [] })),
        open,
      )
      return
    }
    const ids = list.map(id)
    setLocal((now) => [...now.filter((x) => !ids.includes(x)), ...(open ? ids : [])])
  }
  const all = () => model().rules.flatMap((r) => r.scenarios)
  const allOpen = () => all().every(isOpen)

  // A piece with its own comment target, when the block has pieces.
  const Piece = (p: { node: TreeNode; children: JSX.Element }) => (
    <Show when={props.parts?.map.get(p.node)} fallback={p.children}>
      {(part) => (
        <PartShell part={part()} slots={props.parts as PartSlots}>
          {p.children}
        </PartShell>
      )}
    </Show>
  )

  const steps = (s: Scenario) => (
    <For each={s.steps}>
      {(step, i) => (
        <Piece node={step}>
          <p class="req-step" data-group={startsGroup(step, i()) ? "" : undefined}>
            <span class="req-kw">
              <Show when={step.was} fallback={String(step.kw)}>
                <del>{String(step.was)}</del> <ins>{String(step.kw)}</ins>
              </Show>
            </span>{" "}
            <span class="req-text">{props.words(step)}</span>
          </p>
        </Piece>
      )}
    </For>
  )

  const folded = (s: Scenario) => {
    const waiting = () => {
      const found = props.folds?.state(scenarioSection(s))
      const n = found?.comments ?? 0
      return [
        n ? `${n} ${n === 1 ? "comment" : "comments"}` : "",
        found?.pending ? `${found.pending} pending` : "",
      ]
        .filter(Boolean)
        .join(", ")
    }
    return (
      <Piece node={s.title}>
        <div class="req-scenario" data-open={isOpen(s) ? "" : undefined}>
          <h4>
            <button type="button" aria-expanded={isOpen(s)} onClick={() => set([s], !isOpen(s))}>
              <Icon name="chev" class="req-chevron size-4 shrink-0" />
              <span class="req-head">
                <span class="req-name">{props.words(s.title)}</span>
                <Show when={!isOpen(s)}>
                  <span class="req-outcome">{s.outcome}</span>
                  <Show when={waiting()}>
                    <span class="req-waiting">{waiting()}</span>
                  </Show>
                </Show>
              </span>
            </button>
          </h4>
          {/* Kept in the page when closed, so comments and drafts live on. */}
          <div class="req-steps" hidden={!isOpen(s)}>
            {steps(s)}
          </div>
        </div>
      </Piece>
    )
  }

  return (
    <div class="req" data-long={model().long ? "" : undefined}>
      <Show when={model().long}>
        <div class="req-tools">
          <span>{model().summary}</span>
          <button type="button" onClick={() => set(all(), !allOpen())}>
            {allOpen() ? "Close all" : "Open all"}
          </button>
        </div>
      </Show>
      <For each={model().rules}>
        {(rule) => (
          <section class="req-rule">
            <div class="req-about">
              <Piece node={rule.title}>
                <h3>{props.words(rule.title)}</h3>
              </Piece>
              <Show when={rule.note}>
                {(note) => (
                  <Piece node={note()}>
                    <p class="req-note">{props.words(note())}</p>
                  </Piece>
                )}
              </Show>
            </div>
            <div class="req-scenarios">
              <For each={rule.scenarios}>
                {(s) => (
                  <Show
                    when={model().long}
                    fallback={
                      <article class="req-scenario">
                        <Piece node={s.title}>
                          <h4>{props.words(s.title)}</h4>
                        </Piece>
                        {steps(s)}
                      </article>
                    }
                  >
                    {folded(s)}
                  </Show>
                )}
              </For>
            </div>
          </section>
        )}
      </For>
    </div>
  )
}
