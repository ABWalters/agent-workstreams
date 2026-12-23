// A workstream page's one bar: the way back and the brand, the status, the owning session and the
// page's menu. The native app draws its own back and menu, so it hides what is marked web-chrome
// (apps/ios/src/logic/chrome.ts) and keeps the status and the session.
import type { PageSession } from "@status-hub/contract"
import { sessionLabel } from "@status-hub/core"
import { type ParentProps, Show } from "solid-js"
import { Orb } from "./Orb.tsx"
import { Icon } from "./ui.tsx"

export function PageBar(props: ParentProps<{ session: PageSession | null; menu: unknown }>) {
  const label = () => sessionLabel(props.session)
  return (
    <header class="page-bar page-single">
      <div class="relative flex min-h-14 items-center gap-2 sm:gap-3">
        <a
          href="/"
          aria-label="All workstreams"
          class="page-bar-nav web-chrome inline-flex min-h-11 shrink-0 items-center gap-1.5 text-ui font-semibold text-foreground no-underline"
        >
          <Icon name="back" />
          <Orb size={16} />
          <span class="hidden sm:inline">Workstreams</span>
        </a>
        {props.children}
        <p
          class="flex min-w-0 flex-1 gap-1 text-caption text-muted-foreground"
          data-session
          title={[label().name, label().state].filter(Boolean).join(" · ")}
        >
          <span class="truncate">{label().name}</span>
          <Show when={label().state}>
            <span class="shrink-0">· {label().state}</span>
          </Show>
        </p>
        <span class="contents">{props.menu as never}</span>
        <span class="page-bar-dot web-chrome" aria-hidden="true" />
      </div>
    </header>
  )
}
