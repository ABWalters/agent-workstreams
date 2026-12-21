// The mic button and the strip it opens: recording (timer and wave), turning it into text, and the
// ways it can go wrong. The strip sits above the box it dictates into.
import { createEffect, For, onCleanup, onMount, Show } from "solid-js"
import type { Dictated } from "../dictated.ts"
import { BARS, clockText, MAX_SECONDS } from "../dictation.ts"
import { Button, Icon } from "./ui.tsx"

export function MicButton(props: { into: Dictated }) {
  const d = () => props.into.dictation
  const recording = () => d().phase() === "recording"
  const toggle = () => {
    if (recording()) d().stop()
    else d().start()
  }
  onMount(() => {
    // Desktop: Space types, so the shortcut is Cmd or Ctrl + Shift + full stop.
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === ".") {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener("keydown", onKey)
    onCleanup(() => window.removeEventListener("keydown", onKey))
  })
  return (
    <button
      type="button"
      aria-label={recording() ? "Stop recording" : "Dictate"}
      title={recording() ? "Stop recording" : "Dictate (tap, talk, tap to stop)"}
      disabled={d().phase() === "transcribing"}
      onClick={toggle}
      class={`inline-flex size-11 shrink-0 items-center justify-center rounded-full cursor-pointer disabled:cursor-default disabled:opacity-45 ${
        recording()
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <Icon name={recording() ? "square" : "mic"} class="size-5" />
    </button>
  )
}

export function DictationPanel(props: { into: Dictated }) {
  const d = () => props.into.dictation
  const left = () => Math.max(0, Math.ceil(MAX_SECONDS - d().seconds()))
  let strip: HTMLDivElement | undefined
  // A new state is announced politely; the strip is a live region.
  createEffect(() => {
    d().phase()
    strip?.setAttribute("aria-live", "polite")
  })
  return (
    <Show when={d().phase() !== "idle" || props.into.inserted() || d().notice()}>
      <div
        ref={strip}
        class="mb-2 rounded-lg border border-border bg-card p-3 text-small text-foreground shadow-float"
      >
        <Show when={d().phase() === "recording"}>
          <div class="flex items-center gap-3">
            <span class="inline-flex shrink-0 items-center gap-2 font-semibold">
              <span class="size-2 rounded-full bg-destructive" aria-hidden="true" />
              Recording
            </span>
            <span class="tabular-nums text-muted-foreground">{clockText(d().seconds())}</span>
            <Wave levels={d().levels()} />
            <Button
              variant="ghost"
              size="sm"
              class="min-h-11"
              aria-label="Discard recording"
              onClick={d().discard}
            >
              <Icon name="x" />
            </Button>
          </div>
          <p class="mt-2 text-caption text-muted-foreground">
            <Show
              when={d().seconds() >= MAX_SECONDS - 60}
              fallback={`Tap ■ to finish · up to ${clockText(MAX_SECONDS)}`}
            >
              {left()} s left. It stops at {clockText(MAX_SECONDS)} and turns into text.
            </Show>
          </p>
        </Show>
        <Show when={d().phase() === "transcribing"}>
          <div class="flex items-center justify-between gap-3">
            <p>Turning {clockText(d().seconds())} of audio into text…</p>
            <Button variant="ghost" size="sm" class="min-h-11" onClick={d().cancel}>
              Cancel
            </Button>
          </div>
        </Show>
        <Show when={d().phase() === "offline"}>
          <p class="text-destructive">
            Can't reach the hub. This turns into text when you're back.
          </p>
          <Actions into={props.into} />
        </Show>
        <Show when={d().phase() === "failed"}>
          <p class="text-destructive">Couldn't turn this into text. {d().message()}</p>
          <Actions into={props.into} />
        </Show>
        <Show when={d().phase() === "blocked"}>
          <div class="flex items-start justify-between gap-3">
            <p class="text-muted-foreground">{d().message()}</p>
            <Button
              variant="ghost"
              size="sm"
              class="min-h-11"
              aria-label="Dismiss"
              onClick={d().discard}
            >
              <Icon name="x" />
            </Button>
          </div>
        </Show>
        <Show when={d().phase() === "idle" && d().notice()}>
          <p class="text-muted-foreground">{d().notice()} The text is in the box.</p>
        </Show>
        <Show when={d().phase() === "idle" && props.into.inserted()}>
          <div class="flex items-center justify-between gap-3">
            <p class="text-muted-foreground">Dictated. Check it, then send.</p>
            <Button variant="ghost" size="sm" class="min-h-11" onClick={props.into.undo}>
              <Icon name="undo" class="size-3.5" /> Undo
            </Button>
          </div>
          <Show when={props.into.hint()}>
            <p class="mt-2 text-caption text-muted-foreground">
              Short answer? The keyboard's dictation key is instant. Use the mic for longer talk.
            </p>
          </Show>
        </Show>
      </div>
    </Show>
  )
}

function Actions(props: { into: Dictated }) {
  const d = () => props.into.dictation
  return (
    <div class="mt-2 flex items-center gap-2">
      <Button size="sm" class="min-h-11" onClick={d().retry}>
        Try again
      </Button>
      <Button variant="outline" size="sm" class="min-h-11" onClick={d().discard}>
        Discard
      </Button>
      <Show when={d().message() === null || d().phase() === "offline"}>
        <span class="text-caption text-muted-foreground">The recording is kept.</span>
      </Show>
    </div>
  )
}

function Wave(props: { levels: number[] }) {
  return (
    <span
      class="flex h-8 min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden"
      aria-hidden="true"
    >
      <For each={props.levels.slice(-BARS)}>
        {(level) => (
          <span
            class="w-0.5 shrink-0 rounded-full bg-foreground"
            style={{ height: `${Math.round(10 + level * 90)}%` }}
          />
        )}
      </For>
    </span>
  )
}
