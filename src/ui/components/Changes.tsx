// The marks on a changed block: a 2px cobalt bar on its left edge and a caption label at its top
// right. Updated markdown blocks can show a word diff against the previous MDX.

import { wordDiff } from "@threadwrangler/core"
import { For, Show } from "solid-js"
import type { Unseen } from "../seen.ts"
import { clock } from "./Updates.tsx"

export function MarkBar(props: { fading: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={`absolute inset-y-0 left-0 w-1 rounded-full bg-agent mark-fade ${props.fading ? "opacity-0" : ""}`}
    />
  )
}

export function MarkLabel(props: { mark: Unseen; at: string; fading: boolean }) {
  return (
    <span
      class={`absolute top-0 right-0 -translate-y-full mb-1 rounded-pill bg-agent px-2 py-0.5 text-caption font-semibold text-agent-foreground mark-fade ${props.fading ? "opacity-0" : ""}`}
    >
      {props.mark.state === "new" ? "New" : `Updated · ${clock(props.at)}`}
    </span>
  )
}

export function WordDiff(props: { previous: string; current: string }) {
  const parts = () => wordDiff(props.previous, props.current)
  return (
    <p class="whitespace-pre-wrap text-body text-foreground">
      <For each={parts()}>
        {(part) => (
          <Show when={part.kind !== "same"} fallback={<span>{part.text}</span>}>
            <Show
              when={part.kind === "add"}
              fallback={<del class="text-muted-foreground line-through">{part.text}</del>}
            >
              <ins class="rounded-sm bg-agent-soft no-underline">{part.text}</ins>
            </Show>
          </Show>
        )}
      </For>
    </p>
  )
}
