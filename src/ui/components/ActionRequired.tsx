// A step only you can take: a header naming it, the instructions at full width, and one button
// that marks it done. On the page a tick is a draft; in a card it is sent at once.

import type { BlockView } from "@threadwrangler/contract"
import { type ParentProps, Show } from "solid-js"
import type { Actions } from "../actions.ts"
import { Button, Icon } from "./ui.tsx"

export function ActionRequired(
  props: ParentProps<{ block: BlockView; label: string; actions: Actions }>,
) {
  const view = () => props.actions.done(props.block)
  const toggle = () => props.actions.toggleDone(props.block)
  return (
    <section
      id={`action-${props.block.id}`}
      class="flex flex-col gap-3 rounded-lg border border-border bg-card px-4.5 py-4"
    >
      <header class="flex items-center gap-2">
        <Show when={view().on} fallback={<Icon name="action" class="size-4 shrink-0 text-agent" />}>
          <Icon name="check" class="size-4 shrink-0 text-tone-done-bar" />
        </Show>
        <span class="text-small font-medium text-muted-foreground">
          {view().on ? "Action done" : "Action for you"}
        </span>
      </header>
      <h3
        class={`text-strong font-semibold ${view().on ? "text-muted-foreground line-through" : "text-foreground"}`}
      >
        {props.label}
      </h3>
      <div class={`min-w-0 ${view().on ? "text-muted-foreground" : "text-foreground"}`}>
        {props.children}
      </div>
      <footer class="flex justify-end">
        <Show
          when={!view().locked}
          fallback={<span class="text-small font-medium text-muted-foreground">Done</span>}
        >
          <Show
            when={!view().draft}
            fallback={
              <Button variant="outline" size="sm" onClick={toggle}>
                Done · pending · undo
              </Button>
            }
          >
            <Button size="sm" onClick={toggle}>
              <Icon name="check" class="size-3.5" />
              Mark done
            </Button>
          </Show>
        </Show>
      </footer>
    </section>
  )
}
