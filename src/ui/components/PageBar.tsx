// A thread page's one bar: the way back and the brand, the status, the owning session, the
// queue's previous and next and the page's menu. The native app draws its own back, arrows and menu, so it hides what is marked web-chrome
// (apps/ios/src/logic/chrome.ts) and keeps the status and the session.
import type { PageSession } from "@threadwrangler/contract"
import { type Neighbours, sessionLabel } from "@threadwrangler/core"
import { type ParentProps, Show } from "solid-js"
import { homeHref, panelSession } from "../panel.ts"
import { FullView } from "../Shell.tsx"
import { Orb } from "./Orb.tsx"
import { QueueButtons } from "./QueueButtons.tsx"
import { Icon } from "./ui.tsx"

export function PageBar(
  props: ParentProps<{ session: PageSession | null; around: Neighbours; menu: unknown }>,
) {
  const label = () => sessionLabel(props.session)
  return (
    <header class="page-bar page-single">
      <div class="relative flex min-h-14 items-center gap-1 sm:gap-3">
        <a
          href={homeHref()}
          aria-label="All threads"
          class="page-bar-nav web-chrome inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 sm:gap-1.5 text-ui font-semibold text-foreground no-underline"
        >
          <Icon name="back" />
          <Orb size={16} />
          <span class="hidden sm:inline">Threadwrangler</span>
        </a>
        {/* A phone has no width for the pill beside the name: they stack inside the one bar. */}
        <div class="flex min-w-0 flex-1 flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:gap-3">
          {props.children}
          <p
            class="flex w-full min-w-0 gap-1 text-caption text-muted-foreground sm:w-auto sm:flex-1"
            data-session
            title={[label().name, label().state].filter(Boolean).join(" · ")}
          >
            <span class="truncate">{label().name}</span>
            <Show when={label().state}>
              <span class="shrink-0">· {label().state}</span>
            </Show>
          </p>
        </div>
        <QueueButtons around={props.around} />
        <span class="contents">{props.menu as never}</span>
        <Show when={panelSession() === null} fallback={<FullView />}>
          <span class="page-bar-dot web-chrome" aria-hidden="true" />
        </Show>
      </div>
    </header>
  )
}
