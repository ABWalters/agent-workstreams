// On a thread page: the queue is filtered, and how to stop that. Home has its own line.
import { Show } from "solid-js"
import { Icon } from "./ui.tsx"

export function FilterStrip(props: { names: string; alone: boolean; onClear: () => void }) {
  return (
    <Show when={props.names}>
      <div class="web-chrome flex min-h-11 items-center gap-2 border-b border-border px-4 text-small text-muted-foreground">
        <Icon name="filter" class="size-4 shrink-0" />
        <p class="min-w-0 flex-1 py-1" data-filter>
          <span class="block truncate">Queue filtered: {props.names}</span>
          <Show when={props.alone}>
            <span class="block text-caption">Nothing else to go to in this filter.</span>
          </Show>
        </p>
        <button type="button" class="hit text-link" onClick={props.onClear}>
          Clear
        </button>
      </div>
    </Show>
  )
}
