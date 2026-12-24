// Previous and next in the queue, in a page's bar. At an end the button stays, disabled, so the
// other one does not move.
import type { Neighbours } from "@threadwrangler/core"
import { Show } from "solid-js"
import { pageHref } from "../panel.ts"
import { Icon, type IconName } from "./ui.tsx"

export function QueueButtons(props: { around: Neighbours }) {
  return (
    <div class="web-chrome flex shrink-0">
      <Step icon="previous" label="Previous in queue" to={props.around.previous} />
      <Step icon="next" label="Next in queue" to={props.around.next} />
    </div>
  )
}

const BOX = "inline-flex size-11 items-center justify-center rounded-full"

function Step(props: { icon: IconName; label: string; to: string | null }) {
  return (
    <Show
      when={props.to}
      fallback={
        <button type="button" disabled aria-label={props.label} class={`${BOX} opacity-30`}>
          <Icon name={props.icon} />
        </button>
      }
    >
      {(id) => (
        <a
          href={pageHref(id())}
          aria-label={props.label}
          title={props.label}
          class={`${BOX} text-foreground hover:bg-muted`}
        >
          <Icon name={props.icon} />
        </a>
      )}
    </Show>
  )
}
