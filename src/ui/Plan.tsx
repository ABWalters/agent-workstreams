// The goal and milestones of a thread: the strip on a Home card, and the list on its page. What
// they say comes from the core (plan.ts).
import { displayStatus, type Stale, type Thread, type Turn } from "@threadwrangler/contract"
import { type PlanMark, type PlanView, planLines, planView } from "@threadwrangler/core"
import { createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import { Icon } from "./components/ui.tsx"

const SEG: Record<PlanMark, string> = {
  reached: "h-1 bg-tone-done-bar",
  now: "h-2 bg-foreground",
  quiet: "h-2 border border-muted-foreground bg-card",
  you: "h-2 bg-agent",
  ahead: "h-1 bg-border-strong",
}

const Segments = (props: { plan: PlanView }) => (
  <span role="img" aria-label={props.plan.label} class="flex min-w-0 flex-1 items-center gap-0.5">
    <For each={props.plan.marks}>
      {(mark) => <i data-mark={mark} class={`min-w-0 flex-1 rounded-pill ${SEG[mark]}`} />}
    </For>
  </span>
)

export function PlanStrip(props: { plan: PlanView; class?: string }) {
  return (
    <span data-plan-strip class={`flex items-center gap-2.5 ${props.class ?? ""}`}>
      <Segments plan={props.plan} />
      <span class="whitespace-nowrap text-small text-muted-foreground tabular-nums">
        {props.plan.count}
      </span>
    </span>
  )
}

export function Goal(props: { goal: string | undefined }) {
  return (
    <Show when={props.goal}>
      <p data-goal class="mt-2 break-words text-body text-muted-foreground">
        <b class="font-semibold text-foreground">Goal</b> {props.goal}
      </p>
    </Show>
  )
}

const DOT: Record<Exclude<PlanMark, "reached">, string> = {
  now: "bg-foreground",
  quiet: "border border-dashed border-foreground",
  you: "bg-agent",
  ahead: "border border-border-strong",
}

// Open while the agent works, folded to the strip while something needs the user.
export function PlanList(props: { thread: Thread; turn: Turn; stale: Stale | null }) {
  const [now, setNow] = createSignal(Date.now())
  const timer = setInterval(() => setNow(Date.now()), 30_000)
  onCleanup(() => clearInterval(timer))
  const needs = () => displayStatus(props.thread.state, props.turn).kind === "needs"
  const plan = () => planView(props.thread, { stale: props.stale, needs: needs() }, now())
  const [chosen, setChosen] = createSignal<boolean | null>(null)
  const [all, setAll] = createSignal(false)
  const open = () => chosen() ?? !needs()
  return (
    <Show when={plan()}>
      {(p) => (
        <section data-plan class="mt-3.5" aria-label="Milestones">
          <button
            type="button"
            aria-expanded={open()}
            onClick={() => setChosen(!open())}
            class="flex min-h-11 w-full cursor-pointer items-center gap-2.5 text-left"
          >
            <Show
              when={open()}
              fallback={
                <>
                  <Segments plan={p()} />
                  <span class="whitespace-nowrap text-small tabular-nums">{p().count}</span>
                </>
              }
            >
              <span class="text-body font-semibold">{p().count} reached</span>
              <Show when={p().added}>
                <span class="text-small text-muted-foreground">{p().added}</span>
              </Show>
              <span class="ml-auto text-small">Hide</span>
            </Show>
            <Icon name="chev" class={`size-4 ${open() ? "-rotate-90" : "rotate-90"}`} />
          </button>
          <Show when={open()}>
            <ul class="m-0 list-none p-0">
              <For each={planLines(p(), all())}>
                {(line) => (
                  <li>
                    <Switch>
                      <Match when={line.kind === "more" && line}>
                        {(more) => (
                          <button
                            type="button"
                            class="flex min-h-11 cursor-pointer items-center gap-3 text-body text-muted-foreground"
                            onClick={() => setAll(true)}
                          >
                            <span class="flex w-5 justify-center">
                              <Icon name="chev" class="size-3.5" />
                            </span>
                            {more().text}
                          </button>
                        )}
                      </Match>
                      <Match when={line.kind === "row" && line}>
                        {(row) => (
                          <div data-mark={row().mark} class="flex items-start gap-3 py-1.5">
                            <span class="flex h-5 w-5 shrink-0 items-center justify-center">
                              <Show
                                when={row().mark !== "reached"}
                                fallback={<Icon name="check" class="size-4 text-tone-done-bar" />}
                              >
                                <i
                                  class={`size-3.5 rounded-full ${DOT[row().mark as keyof typeof DOT]}`}
                                />
                              </Show>
                            </span>
                            <span
                              class={`min-w-0 flex-1 break-words text-body ${
                                row().mark === "reached" || row().mark === "ahead"
                                  ? "text-muted-foreground"
                                  : "font-semibold"
                              }`}
                            >
                              <span class="sr-only">{SAID[row().mark]}: </span>
                              {row().text}
                            </span>
                            <span class="whitespace-nowrap text-small text-muted-foreground tabular-nums">
                              {row().meta}
                            </span>
                          </div>
                        )}
                      </Match>
                    </Switch>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>
      )}
    </Show>
  )
}

// The mark in words, for a screen reader.
const SAID: Record<PlanMark, string> = {
  reached: "Reached",
  now: "Under way",
  quiet: "Under way",
  you: "Waiting on you",
  ahead: "Ahead",
}
