// The one Snooze and Archive menu: a popover beside its button, or a bottom sheet on a phone.
import { UNTIL_REPLY } from "@threadwrangler/contract"
import { hhmm, month, REPLY_CHOICE, sayTime, snoozeTimes, weekday } from "@threadwrangler/core"
import { createSignal, For, type JSX, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { useCoarse } from "../pointer.ts"
import { Sheet } from "./Sheet.tsx"

export function ShelfMenu(props: {
  // A page's own lines and links, above the choices.
  facts?: JSX.Element
  snoozed: boolean
  archivable: boolean
  onSnooze: (until: string) => void
  onArchive: () => void
  onEnd: () => void
  onRestore?: () => void
  onClose: () => void
}) {
  const coarse = useCoarse()
  const narrow = () => coarse() && window.innerWidth < 640
  const [custom, setCustom] = createSignal(false)
  const title = () => (custom() ? "Pick a time" : props.snoozed ? "Change snooze" : "Snooze")
  let list: HTMLDivElement | undefined
  const items = () => [...(list?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])]
  const focusFirst = () =>
    queueMicrotask(() => {
      const first = items().find((item) => !item.dataset.fact) ?? list?.querySelector("input")
      first?.focus()
    })
  onMount(focusFirst)

  const keys = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === "Escape") {
      e.preventDefault()
      props.onClose()
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
    const all = items()
    if (all.length === 0) return
    e.preventDefault()
    const at = all.indexOf(document.activeElement as HTMLElement)
    all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus()
  }

  const Body = () => (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys move between the items
    <div ref={list} onKeyDown={keys}>
      <Show when={!custom()}>{props.facts}</Show>
      <div class="flex min-h-11 items-center justify-between px-3">
        <h2 class="font-serif text-lede font-medium text-foreground">{title()}</h2>
        <Show when={narrow()}>
          <button type="button" class="text-link text-small" onClick={props.onClose}>
            Cancel
          </button>
        </Show>
      </div>
      <Show when={!custom()} fallback={<Custom onPick={props.onSnooze} />}>
        <For each={snoozeTimes(new Date())}>
          {(t) => (
            <button
              type="button"
              role="menuitem"
              class="shelf-item"
              onClick={() => props.onSnooze(t.at.toISOString())}
            >
              {t.label}
              <small>{when(t)}</small>
            </button>
          )}
        </For>
        <button
          type="button"
          role="menuitem"
          class="shelf-item"
          onClick={() => props.onSnooze(UNTIL_REPLY)}
        >
          {REPLY_CHOICE}
        </button>
        <button
          type="button"
          role="menuitem"
          class="shelf-item"
          onClick={() => {
            setCustom(true)
            focusFirst()
          }}
        >
          Pick a time…
        </button>
        <Show when={props.snoozed}>
          <button type="button" role="menuitem" class="shelf-item" onClick={props.onEnd}>
            End snooze now
          </button>
        </Show>
        <Show when={props.onRestore}>
          <button type="button" role="menuitem" class="shelf-item" onClick={props.onRestore}>
            Restore
          </button>
        </Show>
        <Show when={props.archivable}>
          <div class="mx-3 my-1.5 border-t border-border" />
          <button type="button" role="menuitem" class="shelf-item" onClick={props.onArchive}>
            Archive
            <Show when={!narrow()}>
              <small>E</small>
            </Show>
          </button>
        </Show>
      </Show>
    </div>
  )

  return (
    <Show
      when={narrow()}
      fallback={
        <>
          <button
            type="button"
            class="shelf-scrim"
            tabindex="-1"
            aria-label="Close"
            onClick={props.onClose}
          />
          <div class="shelf-pop" role="menu" aria-label={title()}>
            <Body />
          </div>
        </>
      }
    >
      <Portal>
        <Sheet label={title()} onClose={props.onClose}>
          <div class="pb-5">
            <Body />
          </div>
        </Sheet>
      </Portal>
    </Show>
  )
}

// The real day and time behind each choice; a week away gets its date too.
function when({ label, at }: { label: string; at: Date }): string {
  if (label === "3 hours") return hhmm(at)
  const date = label === "Next week" ? ` ${at.getDate()} ${month(at)}` : ""
  return `${weekday(at)}${date} ${hhmm(at)}`
}

const two = (n: number) => String(n).padStart(2, "0")

// The device's own date and time fields; the button names the result.
function Custom(props: { onPick: (until: string) => void }) {
  const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
  const later = new Date(Date.now() + 2 * 86_400_000)
  const [date, setDate] = createSignal(day(later))
  const [time, setTime] = createSignal("09:00")
  const at = () => new Date(`${date()}T${time()}`)
  const ok = () => at().getTime() > Date.now()
  return (
    <div class="flex flex-col gap-2.5 px-3 pb-2">
      <label class="shelf-field">
        Date
        <input
          type="date"
          min={day(new Date())}
          value={date()}
          onInput={(e) => setDate(e.currentTarget.value)}
        />
      </label>
      <label class="shelf-field">
        Time
        <input type="time" value={time()} onInput={(e) => setTime(e.currentTarget.value)} />
      </label>
      <button
        type="button"
        disabled={!ok()}
        class="h-12 rounded-pill bg-primary font-semibold text-primary-foreground disabled:opacity-45"
        onClick={() => props.onPick(at().toISOString())}
      >
        {ok() ? `Snooze until ${sayTime(at())}` : "Snooze"}
      </button>
      <Show when={!ok()}>
        <p role="alert" class="text-small text-muted-foreground">
          Pick a time later than now.
        </p>
      </Show>
    </div>
  )
}
