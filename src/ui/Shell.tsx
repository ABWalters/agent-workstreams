// The slim top bar shared by Home and a page. On a phone a page's bar is one "‹ Workstreams" row
// (the way back and the brand in one); from 640 px it is the brand and the page keeps its own link.
import { Show } from "solid-js"
import { Orb } from "./components/Orb.tsx"
import { Icon } from "./components/ui.tsx"

export function TopBar(props: { back?: boolean }) {
  return (
    <header class="top-bar flex min-h-14 items-center gap-2.5 text-ui font-semibold text-foreground">
      <Show when={props.back}>
        <a
          href="/"
          class="-ml-1 inline-flex min-h-11 items-center gap-1 text-ui font-medium text-muted-foreground no-underline sm:hidden"
        >
          <Icon name="back" /> Threadwrangler
        </a>
      </Show>
      <div class={`items-center gap-2.5 ${props.back ? "hidden sm:flex" : "flex"}`}>
        <Orb size={16} />
        <a href="/" class="inline-flex min-h-11 items-center text-foreground no-underline">
          Threadwrangler
        </a>
      </div>
    </header>
  )
}
