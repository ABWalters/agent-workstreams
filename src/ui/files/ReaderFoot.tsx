// The reader's Send: only there once something waits, so reading stays quiet. It is the page's one
// Send, so it takes staged answers with it.
import { Show } from "solid-js"
import { Icon } from "../components/ui.tsx"
import type { Drafts } from "../drafts.ts"

export function ReaderFoot(props: {
  drafts: Drafts
  sending: boolean
  error: string | null
  onPending: () => void
  onSend: () => void
}) {
  const comments = () => props.drafts.state().comments.length
  return (
    <Show when={comments() > 0 && !props.drafts.state().compose}>
      <div class="flex flex-col items-center gap-2">
        <Show when={props.error}>
          <p class="rounded-pill bg-card px-3 text-small text-destructive">{props.error}</p>
        </Show>
        <div class="flex items-center gap-1.5 rounded-pill border border-border-strong bg-card p-1 shadow-float">
          <button
            type="button"
            class="min-h-11 cursor-pointer rounded-pill px-3 text-ui font-medium"
            onClick={props.onPending}
          >
            {comments()} pending
          </button>
          <button
            type="button"
            disabled={props.sending}
            class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill bg-primary px-4 text-ui font-semibold text-primary-foreground"
            onClick={props.onSend}
          >
            Send {comments()} {comments() === 1 ? "comment" : "comments"}
            <Icon name="up" class="size-4" />
          </button>
        </div>
      </div>
    </Show>
  )
}
