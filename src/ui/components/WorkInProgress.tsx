// Work in progress: a plain list between rules of what the agent is doing now. Neighbouring blocks
// join into one list: a head over the first, then one row each. It never asks for anything. When the
// hub says the work may have stopped, the head says so and offers one way on.
import type { BlockView, NudgeView, Stopped } from "@status-hub/contract"
import { clock } from "@status-hub/core"
import { createSignal, onCleanup, type ParentProps, Show } from "solid-js"
import { elapsedWords, expectWords } from "../../shared/work.ts"
import { start } from "../startDraft.ts"
import { NudgeButton } from "./NudgeButton.tsx"
import { Button, Icon } from "./ui.tsx"

export function WorkHead(props: {
  workstream: { id: string; title: string }
  titles: string[]
  stopped: Stopped | null
  nudge: NudgeView | null
  onNudged: () => void
}) {
  // "Hand to a session" writes the items into the start box on Home.
  const hand = () => {
    const items = props.titles.map((t) => `- ${t}`).join("\n")
    const text = `Please pick up "${props.workstream.title}" (workstream ${props.workstream.id}). This work was in progress when its session ended:\n${items}`
    start.setText(text)
    location.assign("/?start=1")
  }
  return (
    <Show
      when={props.stopped}
      fallback={
        <header class="work-head">
          <span>
            In progress
            <Show when={props.titles.length > 1}> · {props.titles.length}</Show>
          </span>
          <span class="ml-auto text-caption font-normal">Nothing for you to do</span>
        </header>
      }
    >
      {(stopped) => (
        <div class="work-halt" role="status">
          <Icon name="alert" class="size-5 shrink-0 text-tone-attention-bar" />
          <div class="min-w-0 flex-1 text-small text-muted-foreground">
            <strong class="block text-ui font-semibold text-foreground">May have stopped</strong>
            {stopped().why === "ended"
              ? "The session has ended."
              : `No word from the agent since ${clock(stopped().at)}.`}
          </div>
          <Show
            when={stopped().why === "quiet"}
            fallback={
              <Button variant="outline" size="sm" onClick={hand}>
                Hand to a session
              </Button>
            }
          >
            <NudgeButton
              workstream={props.workstream.id}
              stale={{ since: stopped().at, minutes: 0 }}
              nudge={props.nudge}
              onDone={props.onNudged}
            />
          </Show>
        </div>
      )}
    </Show>
  )
}

export function WorkRow(
  props: ParentProps<{ block: BlockView; title: string; stopped?: boolean }>,
) {
  const [now, setNow] = createSignal(Date.now())
  const tick = setInterval(() => setNow(Date.now()), 15_000)
  onCleanup(() => clearInterval(tick))
  return (
    <div class="work-row" data-stopped={props.stopped ? "" : undefined}>
      <svg class="work-arc" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" />
        <circle class="work-hand" cx="9" cy="9" r="7" />
      </svg>
      <div class="min-w-0">
        <b class="text-ui font-semibold text-foreground">{props.title}</b>
        <div class="work-line text-small text-muted-foreground">{props.children}</div>
      </div>
      <Show when={props.block.work}>
        {(work) => (
          <time class="text-right text-small font-medium whitespace-nowrap tabular-nums">
            <Show
              when={!props.stopped}
              fallback={
                <>
                  <small class="block text-caption font-normal text-muted-foreground">
                    started
                  </small>
                  {clock(work().started)}
                </>
              }
            >
              {elapsedWords(work().started, now())}
              <Show when={work().expect}>
                {(expect) => (
                  <small class="block text-caption font-normal text-muted-foreground">
                    {expectWords(expect())}
                  </small>
                )}
              </Show>
            </Show>
          </time>
        )}
      </Show>
    </div>
  )
}
