import { UNTIL_REPLY, type Workstream } from "@status-hub/contract"
import { said, seeBack } from "@status-hub/core"
// Snooze and Archive on a workstream's page: the ⋯ at the end of the page's bar (S and E on the
// keyboard), and the line that says it is put away.
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js"
import { storage } from "../platform.ts"
import { shelfKey, shelve, shelveAndLeave } from "../shelf.ts"
import { ShelfIcon } from "./ShelfIcon.tsx"
import { ShelfMenu } from "./ShelfMenu.tsx"

type Props = { workstream: Workstream; reread: () => void }

// The popover takes its width and place from the nearest positioned ancestor: the bar's row.
export function ShelfButton(props: Props) {
  const [menu, setMenu] = createSignal(false)
  const w = () => props.workstream
  let more: HTMLButtonElement | undefined
  const archive = () => {
    if (!w().archived) void shelveAndLeave(w().id, "archive")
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
          onEnd={() => {
            setMenu(false)
            void shelve(w().id, "end", undefined, props.reread)
          }}
          onClose={() => {
            setMenu(false)
            more?.focus()
          }}
        />
      </Show>
    </>
  )
}

export function ShelfNote(props: Props) {
  const w = () => props.workstream
  return (
    <Show when={w().snoozed || w().archived}>
      <p class="mt-1.5 flex min-h-11 flex-wrap items-center gap-x-3.5 text-ui text-foreground">
        <span class="inline-flex items-center gap-2">
          <ShelfIcon name={w().snoozed ? "clock" : "box"} />
          {w().snoozed ? said("snooze", w().snoozed?.until ?? UNTIL_REPLY) : "Archived"}
        </span>
        <button
          type="button"
          class="text-link"
          onClick={() =>
            void shelve(w().id, w().snoozed ? "end" : "restore", undefined, props.reread)
          }
        >
          {w().snoozed ? "End snooze" : "Restore"}
        </button>
      </p>
    </Show>
  )
}
