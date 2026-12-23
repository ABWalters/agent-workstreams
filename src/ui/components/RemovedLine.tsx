// The removed blocks of one place, as one line. One block: its name and "Show". More: "N removed",
// which opens the list; each row opens its old text. They are read, and marked unread, as one.

import type { BlockView } from "@status-hub/contract"
import { blockName } from "@status-hub/core"
import { createSignal, For, onCleanup, onMount, Show } from "solid-js"
import type { Mark } from "../changes.ts"
import "../changes.css"
import { ReadOnlyBlock } from "./ReadOnlyBlock.tsx"
import { Icon } from "./ui.tsx"

// Opens the list that holds a block, when the block is picked by name in the changes list.
export const OPEN_REMOVED = "status-hub:open-removed"

// The line or row already names the block, so its old text starts after the opening heading.
function body(block: BlockView): BlockView {
  const [first, ...rest] = block.tree.children ?? []
  if (block.interactive || first?.type !== "heading") return block
  return { ...block, tree: { ...block.tree, children: rest } }
}

export function RemovedLine(props: {
  workstream: string
  marks: Mark[]
  assetUrl: (name: string) => string
  onUnread: (ids: string[]) => void
}) {
  const [open, setOpen] = createSignal(false)
  const [shown, setShown] = createSignal<ReadonlySet<string>>(new Set())
  const ids = () => props.marks.map((m) => m.id)
  const mark = (id: string) => props.marks.find((m) => m.id === id)
  const name = (id: string) => {
    const before = mark(id)?.before
    return before ? blockName(before) : id
  }
  const read = () => props.marks.every((m) => m.read)
  const single = () => ids().length === 1
  const toggle = (id: string) => {
    const next = new Set(shown())
    if (!next.delete(id)) next.add(id)
    setShown(next)
  }

  onMount(() => {
    const reveal = (e: Event) => {
      if (ids().includes((e as CustomEvent<string>).detail)) setOpen(true)
    }
    document.addEventListener(OPEN_REMOVED, reveal)
    onCleanup(() => document.removeEventListener(OPEN_REMOVED, reveal))
  })

  const tick = () => (
    <Show when={read()}>
      <Icon name="check" class="size-3.5" />
    </Show>
  )
  const unread = () => (
    <Show when={read()}>
      <button type="button" class="change-link" onClick={() => props.onUnread(ids())}>
        Mark unread
      </button>
    </Show>
  )
  const old = (id: string) => (
    <Show when={shown().has(id) && mark(id)?.before}>
      {(before) => (
        <div class="removed-old">
          <ReadOnlyBlock
            workstream={props.workstream}
            block={body(before())}
            assetUrl={props.assetUrl}
          />
        </div>
      )}
    </Show>
  )

  return (
    <div class="removed relative -ml-10 pl-10" data-change={ids().join(" ")}>
      <span class="change-bar" classList={{ "change-read": read() }} aria-hidden="true" />
      <Show
        when={!single()}
        fallback={
          <>
            <div class="removed-line">
              {tick()}
              <span class="shrink-0 font-semibold text-foreground">Removed</span>
              <span class="min-w-0 truncate">{name(ids()[0] as string)}</span>
              <button
                type="button"
                class="change-link ml-1"
                aria-expanded={shown().has(ids()[0] as string)}
                onClick={() => toggle(ids()[0] as string)}
              >
                {shown().has(ids()[0] as string) ? "Hide" : "Show"}
              </button>
              <Show when={shown().has(ids()[0] as string)}>{unread()}</Show>
            </div>
            {old(ids()[0] as string)}
          </>
        }
      >
        <div class="removed-line gap-4">
          <button
            type="button"
            class="removed-toggle"
            aria-expanded={open()}
            onClick={() => setOpen(!open())}
          >
            {tick()}
            <span class="shrink-0 font-semibold text-foreground">{ids().length} removed</span>
            <Show when={!open()}>
              <span class="min-w-0 truncate">{ids().map(name).join(", ")}</span>
            </Show>
            <Icon name="down" class={open() ? "rotate-180" : ""} />
          </button>
          <Show when={open()}>{unread()}</Show>
        </div>
        <Show when={open()}>
          <ul class="removed-items">
            <For each={ids()}>
              {(id) => (
                <li data-removed={id}>
                  <button type="button" aria-expanded={shown().has(id)} onClick={() => toggle(id)}>
                    <span class="min-w-0 flex-1 truncate">{name(id)}</span>
                    <Icon name="down" class={shown().has(id) ? "rotate-180" : ""} />
                  </button>
                  {old(id)}
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Show>
    </div>
  )
}
