import type { Workstream } from "@status-hub/contract"
import { sayTime, seeBack } from "@status-hub/core"
// Snooze and Archive on a workstream's page: the ⋯ beside the title (S and E on the keyboard), and
// the line that says it is put away.
import { createEffect, createSignal, onCleanup, onMount, type ParentProps, Show } from "solid-js"
import { storage } from "../platform.ts"
import { shelfKey, shelve, shelveAndLeave } from "../shelf.ts"
import { ShelfIcon } from "./ShelfIcon.tsx"
import { ShelfMenu } from "./ShelfMenu.tsx"

export function PageShelf(props: ParentProps<{ workstream: Workstream; reread: () => void }>) {
  const [menu, setMenu] = createSignal(false)
  const w = () => props.workstream
  let more: HTMLButtonElement | undefined
  const archive = () => {
    if (!w().archived) void shelveAndLeave(w().id, "archive")
  }
  const restore = (action: "end" | "restore") => {
    setMenu(false)
    void shelve(w().id, action, undefined, props.reread)
  }
  createEffect(() => seeBack(w(), storage))
  onMount(() => {
    const keys = (e: KeyboardEvent) => {
      const key = shelfKey(e)
      if (!key) return
      e.preventDefault()
      if (key === "archive") archive()
      else setMenu(true)
    }
    document.addEventListener("keydown", keys)
    onCleanup(() => document.removeEventListener("keydown", keys))
  })
  return (
    <>
      <div class="relative mt-3.5 flex items-start gap-3">
        <div class="min-w-0 flex-1">{props.children}</div>
        <button
          ref={more}
          type="button"
          class="shelf-title-more"
          aria-haspopup="menu"
          aria-expanded={menu()}
          aria-label="Snooze or archive"
          title="Snooze or archive"
          onClick={() => setMenu(!menu())}
        >
          <ShelfIcon name="more" />
        </button>
        <Show when={menu()}>
          <ShelfMenu
            snoozed={!!w().snoozed}
            archivable={!w().archived}
            onSnooze={(until) => {
              setMenu(false)
              void shelveAndLeave(w().id, "snooze", until)
            }}
            onArchive={archive}
            onEnd={() => restore("end")}
            onClose={() => {
              setMenu(false)
              more?.focus()
            }}
          />
        </Show>
      </div>
      <Show when={w().snoozed || w().archived}>
        <p class="mt-1.5 flex min-h-11 flex-wrap items-center gap-x-3.5 text-ui text-foreground">
          <span class="inline-flex items-center gap-2">
            <ShelfIcon name={w().snoozed ? "clock" : "box"} />
            {w().snoozed
              ? `Snoozed until ${sayTime(new Date(w().snoozed?.until ?? ""))}`
              : "Archived"}
          </span>
          <button
            type="button"
            class="text-link"
            onClick={() => restore(w().snoozed ? "end" : "restore")}
          >
            {w().snoozed ? "End snooze" : "Restore"}
          </button>
        </p>
      </Show>
    </>
  )
}
