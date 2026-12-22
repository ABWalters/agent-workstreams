// A changed block's mark: a subtle bar in the margin, and above the block one line with a "New" or
// "Updated" badge. Once read the badge goes and the bar stays; pressing the bar brings the line back,
// for the changes and "Mark unread".
import { createSignal, Show } from "solid-js"
import type { Mark } from "../changes.ts"
import "../changes.css"
import { clock } from "./Updates.tsx"
import { Icon } from "./ui.tsx"

export function ChangeMark(props: {
  mark: Mark
  at: string
  diffOpen: boolean
  onDiff: () => void
  onUnread: () => void
}) {
  const [asked, setAsked] = createSignal(false)
  const badge = () => props.mark.badge !== "gone"
  const line = () => badge() || asked() || props.diffOpen
  const word = () => (props.mark.kind === "new" ? "New" : "Updated")
  return (
    <>
      <button
        type="button"
        class="change-bar"
        classList={{ "change-read": props.mark.read }}
        aria-label={`${word()} block: show details`}
        aria-expanded={line()}
        onClick={() => setAsked(!asked())}
      />
      <Show when={line()}>
        <div class="change-line">
          <Show when={badge()}>
            <span
              class="change-badge"
              classList={{
                "change-read": props.mark.read,
                "change-leaving": props.mark.badge === "leaving",
              }}
            >
              {word()}
              <Show when={props.mark.read}>
                <Icon name="check" class="size-3" />
              </Show>
            </span>
          </Show>
          <span class="tabular-nums">{clock(props.at)}</span>
          <Show when={props.mark.kind === "updated" && props.mark.before}>
            <button
              type="button"
              class="change-link"
              aria-expanded={props.diffOpen}
              onClick={props.onDiff}
            >
              {props.diffOpen ? "Hide changes" : "Show changes"}
            </button>
          </Show>
          <Show when={props.mark.read}>
            <button type="button" class="change-link" onClick={props.onUnread}>
              Mark unread
            </button>
          </Show>
        </div>
      </Show>
    </>
  )
}

export function ComparedWith(props: { since?: string }) {
  const day = (at: string) =>
    new Date(at).toLocaleDateString([], { day: "numeric", month: "short" })
  return (
    <Show when={props.since}>
      {(since) => (
        <p class="mt-2 text-caption text-muted-foreground">
          Compared with what you last read, {day(since())}, {clock(since())}
        </p>
      )}
    </Show>
  )
}
