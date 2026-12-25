// The web Settings' sections and rows.
import { DAY_NAMES } from "@threadwrangler/core"
import { For, type ParentProps, Show } from "solid-js"

export function Section(props: ParentProps<{ title: string; note?: string; off?: boolean }>) {
  return (
    <section class="mt-8">
      <h2 class="font-serif text-title font-semibold text-foreground">
        {props.title}
        <Show when={props.note}>
          <span class="font-medium text-muted-foreground"> {props.note}</span>
        </Show>
      </h2>
      <fieldset disabled={props.off} class="m-0 border-0 p-0 disabled:opacity-45">
        {props.children}
      </fieldset>
    </section>
  )
}

export function Row(props: ParentProps<{ label: string; note?: string }>) {
  return (
    <div class="flex min-h-14 flex-wrap items-center gap-3 border-b border-border py-2">
      <div class="min-w-0 flex-1">
        <div class="text-ui font-medium text-foreground">{props.label}</div>
        <Show when={props.note}>
          <div class="text-small text-muted-foreground">{props.note}</div>
        </Show>
      </div>
      {props.children}
    </div>
  )
}

export const control =
  "min-h-10 rounded-pill border border-border-strong bg-card px-3 text-ui text-foreground"

export function Toggle(props: { label: string; on: boolean; change: (on: boolean) => void }) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-checked={props.on}
      aria-label={props.label}
      class="size-5 accent-primary"
      checked={props.on}
      onChange={(e) => props.change(e.currentTarget.checked)}
    />
  )
}

export function Days(props: { picked: number[]; what: string; change: (days: number[]) => void }) {
  const toggle = (day: number) =>
    props.change(
      props.picked.includes(day)
        ? props.picked.filter((d) => d !== day)
        : [...props.picked, day].sort(),
    )
  return (
    <div class="my-3 flex max-w-sm justify-between gap-1">
      <For each={DAY_NAMES}>
        {(name, day) => (
          <button
            type="button"
            aria-label={`${name}${props.what}`}
            aria-pressed={props.picked.includes(day())}
            onClick={() => toggle(day())}
            class={`size-10 cursor-pointer rounded-pill border text-small font-semibold ${
              props.picked.includes(day())
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-strong bg-card text-foreground"
            }`}
          >
            {name[0]}
          </button>
        )}
      </For>
    </div>
  )
}
