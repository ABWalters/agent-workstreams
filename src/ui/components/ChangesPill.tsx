// "N changes · Next" above the reply box. Next puts the next unread change at the top (key "u"); the
// count opens the list with "Mark all read". At zero it says "All read", then leaves.

import type { BlockView } from "@status-hub/contract"
import { blockName, shortcutFor } from "@status-hub/core"
import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from "solid-js"
import type { Changes, Mark } from "../changes.ts"
import "../changes.css"
import { REVEAL } from "../sent.ts"
import { OPEN_REMOVED } from "./RemovedLine.tsx"
import { Icon } from "./ui.tsx"

const ALL_READ_MS = 1600
// A change whose top is above this line has been reached already.
const NEXT_LINE = 110

export function ChangesPill(props: {
  changes: Changes
  blocks: BlockView[]
  open: boolean
  onOpen: (open: boolean) => void
  // True while the keyboard, a sheet or the comment bar is open.
  hidden: boolean
}) {
  const [done, setDone] = createSignal(false)
  const unread = () => props.changes.unread()
  const count = createMemo(() => unread().length)
  let timer: ReturnType<typeof setTimeout> | undefined
  createEffect(
    on(
      count,
      (now, before) => {
        clearTimeout(timer)
        setDone(now === 0 && !!before)
        if (now === 0 && before) timer = setTimeout(() => setDone(false), ALL_READ_MS)
      },
      { defer: true },
    ),
  )

  const element = (id: string) => document.querySelector<HTMLElement>(`[data-change~="${id}"]`)
  // `open` also opens the line that holds a removed block, and scrolls to its row.
  const go = (id: string, open = false) => {
    document.dispatchEvent(new CustomEvent(REVEAL, { detail: id }))
    if (open) document.dispatchEvent(new CustomEvent(OPEN_REMOVED, { detail: id }))
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const row = open ? document.querySelector<HTMLElement>(`[data-removed="${id}"]`) : null
    ;(row ?? element(id))?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" })
  }
  // Unread changes in page order; the first below the top of the screen is next.
  const next = () => {
    const list = unread()
      .flatMap((m) => {
        const el = element(m.id)
        return el ? [{ id: m.id, top: el.getBoundingClientRect().top }] : []
      })
      .sort((a, b) => a.top - b.top)
    const target = list.find((c) => c.top > NEXT_LINE) ?? list[0]
    if (target) go(target.id)
  }

  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onOpen(false)
      if (shortcutFor(e) !== "change" || count() === 0) return
      e.preventDefault()
      next()
    }
    document.addEventListener("keydown", key)
    onCleanup(() => {
      document.removeEventListener("keydown", key)
      clearTimeout(timer)
    })
  })

  const rows = () => {
    const marks = Object.values(props.changes.marks())
    const at = (m: Mark) => {
      const i = props.blocks.findIndex((b) => b.id === (m.kind === "removed" ? m.after : m.id))
      return m.kind === "removed" ? i + 0.5 : i
    }
    return marks.filter((m) => !m.read || m.badge !== "gone").sort((a, b) => at(a) - at(b))
  }
  const name = (m: Mark) => {
    const block = props.blocks.find((b) => b.id === m.id) ?? m.before
    return block ? blockName(block) : m.id
  }
  const word = { new: "New", updated: "Updated", removed: "Removed" }

  return (
    <Show when={!props.hidden && (count() > 0 || done())}>
      <div class="change-pill-row">
        <Show
          when={count() > 0}
          fallback={
            <div class="change-pill gap-2 px-4" role="status">
              <Icon name="check" class="size-3.5" /> All read
            </div>
          }
        >
          <div class="change-pill">
            <button
              type="button"
              aria-expanded={props.open}
              aria-label={`${count()} unread changes. Show the list`}
              onClick={() => props.onOpen(!props.open)}
            >
              {count()} {count() === 1 ? "change" : "changes"}
            </button>
            <button type="button" class="font-semibold" onClick={next}>
              Next <Icon name="down" class="size-3.5" />
            </button>
          </div>
        </Show>
        <Show when={props.open && count() > 0}>
          <button
            type="button"
            class="change-scrim"
            aria-label="Close the list"
            tabIndex={-1}
            onClick={() => props.onOpen(false)}
          />
          <div class="change-list" role="dialog" aria-label="Changes since you last read">
            <div class="flex min-h-11 items-center justify-between px-2.5">
              <h2 class="font-serif text-lede">{count()} unread</h2>
              <button
                type="button"
                class="change-link"
                onClick={() => {
                  props.changes.readAll()
                  props.onOpen(false)
                }}
              >
                Mark all read
              </button>
            </div>
            <ul class="overflow-auto">
              <For each={rows()}>
                {(m) => (
                  <li class="flex min-h-11 items-center gap-2.5 rounded-md px-2.5 hover:bg-muted">
                    <span class="flex w-3.5 shrink-0 justify-center" aria-hidden="true">
                      <Show when={m.read} fallback={<span class="size-2 rounded-full bg-agent" />}>
                        <Icon name="check" class="size-3.5" />
                      </Show>
                    </span>
                    <button
                      type="button"
                      class="min-h-11 min-w-0 flex-1 truncate text-left text-ui"
                      classList={{ "text-muted-foreground": m.read, "font-medium": !m.read }}
                      onClick={() => {
                        props.onOpen(false)
                        go(m.id, true)
                      }}
                    >
                      {name(m)}
                    </button>
                    <Show
                      when={m.read}
                      fallback={
                        <span class="text-caption text-muted-foreground">{word[m.kind]}</span>
                      }
                    >
                      <button
                        type="button"
                        class="change-link"
                        onClick={() => props.changes.markUnread(m.id)}
                      >
                        Mark unread
                      </button>
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </Show>
      </div>
    </Show>
  )
}
