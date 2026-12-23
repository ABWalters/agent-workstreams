// The slim top bar shared by Home and a page. On a phone a page's bar is one "‹ Workstreams" row
// (the way back and the brand in one); from 640 px it is the brand and the page keeps its own link.
import { Show } from "solid-js"
import { Orb } from "./components/Orb.tsx"
import { Icon } from "./components/ui.tsx"

// `column` puts the bar in a page's reading column; without it, it takes Home's width.
export function TopBar(props: { back?: boolean; column?: boolean }) {
  return (
    <header class="top-bar" classList={{ "page-single": props.column }}>
      <div
        class="flex min-h-14 items-center gap-2.5 text-ui font-semibold text-foreground"
        classList={{ "page-column": props.column }}
      >
        <Show when={props.back}>
          <a
            href="/"
            class="-ml-1 inline-flex min-h-11 items-center gap-1 text-ui font-medium text-muted-foreground no-underline sm:hidden"
          >
            <Icon name="back" /> Workstreams
          </a>
        </Show>
        <div class={`items-center gap-2.5 ${props.back ? "hidden sm:flex" : "flex"}`}>
          <Orb size={16} />
          <a href="/" class="inline-flex min-h-11 items-center text-foreground no-underline">
            Workstreams
          </a>
        </div>
      </div>
    </header>
  )
}
