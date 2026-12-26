// The thread page's status line, under the title. The words and their age come from the core.
import type { Notification, Stale, Thread } from "@threadwrangler/contract"
import { statusLine } from "@threadwrangler/core"
import { createSignal, onCleanup, Show } from "solid-js"

export function StatusSay(props: {
  thread: Thread
  note: Notification | undefined
  stale: Stale | null
}) {
  const [now, setNow] = createSignal(Date.now())
  const timer = setInterval(() => setNow(Date.now()), 30_000)
  onCleanup(() => clearInterval(timer))
  const status = () => statusLine(props.thread, props.note, props.stale, now())
  return (
    <Show when={status().text}>
      <div data-status class="mt-4 border-t border-border pt-3.5">
        <p
          class="break-words text-strong font-medium"
          classList={{ "text-muted-foreground": status().old }}
        >
          {status().text}
        </p>
        <p class="mt-0.5 text-small text-muted-foreground">{status().said}</p>
      </div>
    </Show>
  )
}
