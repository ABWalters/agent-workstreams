// The Updates feed as a rail: a serif heading, a time column, dots coloured by tone, your own
// actions as a ring. The latest three show; the rest fold behind "Show N earlier".
import { createSignal, For, Show } from "solid-js"
import { Icon } from "./ui.tsx"

export type Tone = "neutral" | "attention" | "done" | "you"
export type FeedItem = { at: string; tone: Tone; text: string; meta?: string }

const SHOWN = 3

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

export const DOT: Record<Tone, string> = {
  neutral: "bg-tone-neutral-bar",
  attention: "bg-tone-attention-bar",
  done: "bg-tone-done-bar",
  you: "border-2 border-foreground bg-card",
}

// bare: the caller draws the heading (the timeline panel does), so only the entries show.
export function Feed(props: { items: FeedItem[]; heading?: string; bare?: boolean }) {
  const [all, setAll] = createSignal(false)
  const shown = () => (all() ? props.items : props.items.slice(0, SHOWN))
  const hidden = () => props.items.length - SHOWN
  const day = new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })
  return (
    <Show when={props.items.length > 0}>
      <section aria-label="Updates">
        <Show when={!props.bare}>
          <div class="flex items-baseline gap-2.5">
            <h2 class="font-serif text-heading font-medium text-foreground">
              {props.heading ?? "Today"}
            </h2>
            <span class="text-small text-muted-foreground">{day}</span>
          </div>
        </Show>
        <ol class={props.bare ? "flex flex-col" : "mt-3.5 flex flex-col"}>
          <For each={shown()}>
            {(item) => (
              <li class="flex gap-3 pb-3.5 last:pb-0">
                <time class="w-14 shrink-0 whitespace-nowrap pt-px text-right text-small text-muted-foreground tabular-nums">
                  {clock(item.at)}
                </time>
                <span class="relative flex w-2.5 shrink-0 justify-center">
                  <span
                    class={`relative z-10 mt-1 size-2.5 rounded-full ring-3 ring-background ${DOT[item.tone]}`}
                  />
                  <span class="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border last:hidden" />
                </span>
                <div class="min-w-0 flex-1">
                  <p
                    class="truncate text-ui font-medium leading-snug text-foreground"
                    title={item.text}
                  >
                    {item.text}
                  </p>
                  <Show when={item.meta}>
                    <p class="mt-0.5 text-small text-muted-foreground">{item.meta}</p>
                  </Show>
                </div>
              </li>
            )}
          </For>
        </ol>
        <Show when={props.items.length > SHOWN}>
          <button
            type="button"
            onClick={() => setAll(!all())}
            class="mt-2 inline-flex h-7 items-center gap-1.5 rounded-pill border border-border-strong bg-card px-3 text-caption text-foreground"
          >
            {all() ? "Show fewer" : `Show ${hidden()} earlier`}
            <Icon name={all() ? "chev" : "down"} class="size-3.5" />
          </button>
        </Show>
      </section>
    </Show>
  )
}
