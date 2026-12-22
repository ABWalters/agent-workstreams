// A removed block: one dashed line in its old place; "Show" opens the old text.

import { blockName } from "@status-hub/core"
import { createSignal, Show } from "solid-js"
import type { Mark } from "../changes.ts"
import "../changes.css"
import { ReadOnlyBlock } from "./ReadOnlyBlock.tsx"
import { Icon } from "./ui.tsx"

export function RemovedStub(props: {
  workstream: string
  mark: Mark
  assetUrl: (name: string) => string
  onUnread: () => void
}) {
  const [open, setOpen] = createSignal(false)
  return (
    <div class="relative -ml-10 pl-10" data-change={props.mark.id}>
      <span class="change-bar" classList={{ "change-read": props.mark.read }} aria-hidden="true" />
      <div class="change-stub">
        <span class="shrink-0 font-semibold text-foreground">Removed</span>
        <span class="min-w-0 flex-1 truncate">
          {props.mark.before ? blockName(props.mark.before) : props.mark.id}
        </span>
        <Show when={props.mark.read}>
          <Icon name="check" class="size-3.5 shrink-0" />
          <button type="button" class="change-link" onClick={props.onUnread}>
            Mark unread
          </button>
        </Show>
        <button
          type="button"
          class="change-link"
          aria-expanded={open()}
          onClick={() => setOpen(!open())}
        >
          {open() ? "Hide" : "Show"}
        </button>
      </div>
      <Show when={open() && props.mark.before}>
        {(before) => (
          <div class="px-4 pt-2 text-muted-foreground">
            <ReadOnlyBlock
              workstream={props.workstream}
              block={before()}
              assetUrl={props.assetUrl}
            />
          </div>
        )}
      </Show>
    </div>
  )
}
