// The Sent card's graphic. Its slot holds one static icon: the arrow while the send is with the agent,
// an alert when it was not delivered. The word "Sent." carries a cobalt stamp, a stroke underlining it
// once when the hold ends (V5, "Underline stamp"). The stamp is decoration: aria-hidden, not a link,
// no pointer, no text decoration. Reduced motion shows the stroke whole (see `.sent-stamp` in theme.css).
import type { JSX } from "solid-js"
import { takeStamp } from "../sent.ts"
import { Icon } from "./ui.tsx"

export function SentGlyph(props: { failed?: boolean }) {
  return (
    <span
      class={`flex size-9 shrink-0 items-center justify-center rounded-full border border-border ${props.failed ? "text-destructive" : "text-agent"}`}
    >
      <Icon name={props.failed ? "alert" : "up"} class="size-4" />
    </span>
  )
}

// "Sent." with its stamp. `ids` are the pending sends; the stamp plays only if one of them was held
// in this page (takeStamp), and only on the mount that follows the hold.
export function SentWord(props: { ids: string[]; children: JSX.Element }) {
  const play = takeStamp(props.ids)
  return (
    <span class="relative inline-block">
      {props.children}
      <svg class={`sent-stamp ${play ? "play" : ""}`} viewBox="0 0 52 10" aria-hidden="true">
        <path d="M2 6c10-3 22-4 34-2 5 .8 9 1.4 14 0" />
      </svg>
    </span>
  )
}
