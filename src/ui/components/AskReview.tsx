// The Review step of an Asks group: each question's answer in one row. A row opens its question.
// On the page, the button posts the page's whole batch, the same as the composer's Send: every
// draft on the page, with the same undo hold and Sent card. A chat card has no Review step.
import { For } from "solid-js"
import type { BlockView, GroupedAsk } from "../../shared/types.ts"
import type { Actions } from "../actions.ts"
import { Button, Icon } from "./ui.tsx"

export function AskReview(props: {
  block: BlockView
  asks: GroupedAsk[]
  actions: Actions
  onOpen: (id: string) => void
  onBack: () => void
}) {
  return (
    <div>
      <p class="text-caption font-medium text-muted-foreground">Review</p>
      <ol class="mt-1 flex flex-col">
        <For each={props.asks}>
          {(ask, i) => {
            const view = () => props.actions.answer(props.block, ask.id)
            const labels = () =>
              ask.options.filter((o) => view().choice.includes(o.id)).map((o) => o.label)
            const text = () => (labels().length > 0 ? labels().join(", ") : view().text)
            const word = () => (view().locked ? "Sent" : view().draft ? "Edit" : "Answer")
            return (
              <li>
                <button
                  type="button"
                  data-review-row={ask.id}
                  onClick={() => props.onOpen(ask.id)}
                  class="flex w-full min-w-0 items-center gap-3 border-t border-border py-2.5 text-left"
                >
                  <span class="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-caption font-semibold tabular-nums text-muted-foreground">
                    {i() + 1}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-small text-muted-foreground">
                      {ask.question}
                    </span>
                    <span
                      class={`block truncate text-strong font-medium ${text() ? "text-foreground" : "text-muted-foreground"}`}
                    >
                      {text() || "Not answered"}
                    </span>
                  </span>
                  <span
                    class={`shrink-0 text-caption font-medium ${word() === "Answer" ? "text-agent-ink" : "text-muted-foreground"}`}
                  >
                    {word()}
                  </span>
                  <Icon name="chev" class="size-3.5 text-muted-foreground" />
                </button>
              </li>
            )
          }}
        </For>
      </ol>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" onClick={props.onBack}>
          <Icon name="back" class="size-3.5" /> Back
        </Button>
        {props.actions.pageSend ? (
          <Button
            variant="agent"
            disabled={props.actions.pageSend.disabled()}
            onClick={() => props.actions.pageSend?.run()}
          >
            {props.actions.pageSend.label()}
            <Icon name="up" class="size-3.5" />
          </Button>
        ) : null}
      </div>
      <p class="mt-3 text-caption text-muted-foreground">
        Send posts everything drafted on this page, the same as the Send below. Open questions stay
        for later.
      </p>
    </div>
  )
}
