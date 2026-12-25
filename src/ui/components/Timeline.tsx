// A timeline: one run of timed events down a line, or two side by side that share some of them
// (docs/design/2026-12-25-pictures).
import type { TreeNode } from "@threadwrangler/contract"
import { type TimelineCell, type TimelineRow, timelineOf } from "@threadwrangler/core"
import { createMemo, For, type JSX, Show } from "solid-js"
import { PartShell, type PartSlots } from "./Part.tsx"
import "./Timeline.css"

type Props = {
  node: TreeNode
  parts?: PartSlots
  // Draws the words of a line.
  words: (node: TreeNode) => JSX.Element
}

export function Timeline(props: Props) {
  const model = createMemo(() => timelineOf(props.node))
  const Piece = (p: { node: TreeNode; children: JSX.Element }) => (
    <Show when={props.parts?.map.get(p.node)} fallback={p.children}>
      {(part) => (
        <PartShell part={part()} slots={props.parts as PartSlots}>
          {p.children}
        </PartShell>
      )}
    </Show>
  )

  const cell = (row: TimelineRow, c: TimelineCell) => (
    <div
      class="tl-cell"
      data-live={c.live ? "" : undefined}
      data-first={c.first ? "" : undefined}
      data-last={c.last ? "" : undefined}
      data-ends={c.moment?.result ? "" : undefined}
      data-key={c.moment?.key ? "" : undefined}
    >
      <Show when={row.wait}>{(wait) => <span class="tl-wait">{wait()}</span>}</Show>
      <Show when={c.moment}>
        {(moment) => (
          <>
            <Piece node={moment().what}>
              <div class="tl-moment">
                <time>{props.words(row.time)}</time>
                <p>{props.words(moment().what)}</p>
              </div>
            </Piece>
            <Show when={moment().result}>
              {(result) => (
                <Piece node={result()}>
                  <p class="tl-result">{props.words(result())}</p>
                </Piece>
              )}
            </Show>
          </>
        )}
      </Show>
    </div>
  )

  return (
    <div class="tl" data-columns={model().tracks.length ? "" : undefined}>
      <Show when={model().tracks.length}>
        <For each={model().tracks}>{(track) => <b class="tl-track">{props.words(track)}</b>}</For>
      </Show>
      <For each={model().rows}>
        {(row) => (
          <Show
            when={row.all}
            fallback={
              <div class="tl-row" style={{ "--room": `${row.room}px` }}>
                <For each={row.cells}>{(c) => cell(row, c)}</For>
              </div>
            }
          >
            {(all) => (
              <div class="tl-row tl-both" style={{ "--room": `${row.room}px` }}>
                <For each={row.cells}>
                  {(c) => <i aria-hidden="true" data-live={c.live ? "" : undefined} />}
                </For>
                <Piece node={all()}>
                  <p>
                    <span>
                      <time>{props.words(row.time)}</time> {props.words(all())}
                    </span>
                  </p>
                </Piece>
              </div>
            )}
          </Show>
        )}
      </For>
    </div>
  )
}
