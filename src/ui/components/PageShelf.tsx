import type { Thread } from "@threadwrangler/contract"
import { type PageHead, seeBack } from "@threadwrangler/core"
// A thread page's ⋯ at the end of its bar (S and E on the keyboard): what the page is about, its
// earlier version, and Snooze and Archive.
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js"
import { storage } from "../platform.ts"
import { shelfKey, shelve, shelveAndLeave } from "../shelf.ts"
import { PageFacts } from "./PageFacts.tsx"
import { ShelfIcon } from "./ShelfIcon.tsx"
import { ShelfMenu } from "./ShelfMenu.tsx"

type Props = { thread: Thread; head: PageHead; reread: () => void }

// The popover takes its width and place from the nearest positioned ancestor: the bar's row.
export function ShelfButton(props: Props) {
  const [menu, setMenu] = createSignal(false)
  const w = () => props.thread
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
        class="page-more"
        aria-haspopup="menu"
        aria-expanded={menu()}
        aria-label="More"
        title="More"
        onClick={() => setMenu(!menu())}
      >
        <ShelfIcon name="more" />
      </button>
      <Show when={menu()}>
        <ShelfMenu
          facts={<PageFacts thread={w().id} head={props.head} />}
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
          {...(w().archived
            ? {
                onRestore: () => {
                  setMenu(false)
                  void shelve(w().id, "restore", undefined, props.reread)
                },
              }
            : {})}
          onClose={() => {
            setMenu(false)
            more?.focus()
          }}
        />
      </Show>
    </>
  )
}
