// The slim top bar shared by Home and a page. On a phone a page's bar is one "‹ Threadwrangler" row
// (the way back and the brand in one); from 640 px it is the brand and the page keeps its own link.
import { Show } from "solid-js"
import { Orb } from "./components/Orb.tsx"
import { Icon } from "./components/ui.tsx"
import { homeHref, panelSession } from "./panel.ts"

// `column` puts the bar in a page's reading column; without it, it takes Home's width.
export function TopBar(props: { back?: boolean; column?: boolean }) {
  if (panelSession() !== null) return <PanelBar back={props.back} />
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
            <Icon name="back" /> Threadwrangler
          </a>
        </Show>
        <div class={`items-center gap-2.5 ${props.back ? "hidden sm:flex" : "flex"}`}>
          <Orb size={16} />
          <a href="/" class="inline-flex min-h-11 items-center text-foreground no-underline">
            Threadwrangler
          </a>
        </div>
      </div>
    </header>
  )
}

// The panel's bar: the way back (on a page), what it shows (on the list), and the full view.
export function PanelBar(props: { back?: boolean; title?: string; sub?: string }) {
  return (
    <header class="top-bar flex min-h-14 items-center gap-2.5">
      <Show
        when={props.back}
        fallback={
          <>
            <Orb size={16} />
            <div class="min-w-0 flex-1">
              <b class="block truncate text-ui font-semibold text-foreground" title={props.title}>
                {props.title}
              </b>
              <span class="block truncate text-caption text-muted-foreground">{props.sub}</span>
            </div>
          </>
        }
      >
        <a
          href={homeHref()}
          class="mr-auto -ml-1 inline-flex min-h-11 items-center gap-1 text-ui font-medium text-muted-foreground no-underline"
        >
          <Icon name="back" /> Threadwrangler
        </a>
      </Show>
      <FullView />
    </header>
  )
}

// The same address without the panel, in a new tab.
export function FullView() {
  return (
    <a
      href={location.pathname.replace(/^\/panel/, "") || "/"}
      target="_blank"
      rel="noreferrer"
      aria-label="Open the full view"
      title="Open the full view"
      class="inline-flex size-11 shrink-0 items-center justify-center text-muted-foreground"
    >
      <Icon name="external" />
    </a>
  )
}
