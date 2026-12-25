// Keyboard triage on the desk. It listens on the window, after everything else has had the key: a
// card, a menu or a popover that took it keeps it.
import { deskKey, stepId } from "@threadwrangler/core"
import { onCleanup, onMount } from "solid-js"
import { current, dismiss } from "../snackbar.ts"
import { goTo, openId, pageHref } from "./route.ts"

const CONTROL = "a, button, summary, [role=radio], [role=checkbox], [role=tab]"

// A sheet, dialog or menu is over the desk.
export const covered = () =>
  !!document.querySelector("[data-sheet], [data-reader], [role=dialog], [role=menu]")

const row = (id: string) => document.querySelector<HTMLElement>(`.desk-left [data-row="${id}"]`)

export function pickOption(block: string, index: number): void {
  const options = document.querySelectorAll<HTMLElement>(
    `#block-${block} [role=radio], #block-${block} [role=checkbox]`,
  )
  const option = options[index]
  option?.click()
  option?.focus({ preventScroll: true })
}

export function useDeskKeys(props: {
  // The list's rows, in order.
  ids: () => string[]
  toggleList: () => void
  showList: () => void
}) {
  // J and K beside a page open the neighbour; on Today they move the focus down the list, where
  // Enter, S and E already work on a row.
  const step = (delta: 1 | -1) => {
    const open = openId()
    const focused = (document.activeElement as HTMLElement | null)?.dataset.row ?? null
    const next = stepId(props.ids(), open ?? focused, delta)
    if (!next) return
    if (open) goTo(pageHref(next))
    else row(next)?.focus()
  }
  const start = () => {
    props.showList()
    const box = document.querySelector<HTMLElement>(".desk-left .start-box")
    const field = box?.querySelector("textarea")
    if (field) field.focus()
    else box?.querySelector("button")?.click()
  }
  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || covered()) return
      // Escape leaves a field first.
      if (e.key === "Escape" && !deskKey(e)) return (e.target as HTMLElement).blur?.()
      const command = deskKey(e)
      if (!command) return
      const done = () => e.preventDefault()
      switch (command.do) {
        case "next":
        case "prev":
          done()
          return step(command.do === "next" ? 1 : -1)
        case "open": {
          const first = props.ids()[0]
          if (openId() || !first || (e.target as Element).closest?.(CONTROL)) return
          done()
          return goTo(pageHref(first))
        }
        case "back":
          if (!openId()) return
          done()
          return goTo("/")
        case "reply": {
          const field = document.querySelector<HTMLTextAreaElement>(
            ".desk-main [data-bar] textarea",
          )
          if (!field) return
          done()
          return field.focus()
        }
        case "start":
          done()
          return start()
        case "undo": {
          const notice = current()
          if (!notice?.undo || !notice.action) return
          done()
          notice.action.run()
          return dismiss(notice.id)
        }
        case "list":
          done()
          return props.toggleList()
      }
    }
    window.addEventListener("keydown", key)
    onCleanup(() => window.removeEventListener("keydown", key))
  })
}
