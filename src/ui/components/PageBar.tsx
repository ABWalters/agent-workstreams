// A thread page's one bar: the way back, the status over the owning session, the queue's previous
// and next and the page's ⋯ menu. From 640 px the status and session share one line. The native app
// draws its own back, arrows and menu, so it hides what is marked web-chrome
// (apps/ios/src/logic/chrome.ts) and keeps the status and the session.
import type { Neighbours, PageHead } from "@threadwrangler/core"
import { Show } from "solid-js"
import { homeHref, panelSession } from "../panel.ts"
import { FullView } from "../Shell.tsx"
import { Orb } from "./Orb.tsx"
import { QueueButtons } from "./QueueButtons.tsx"
import { Icon } from "./ui.tsx"

const DOT = { needs: "bg-agent", agent: "bg-foreground", quiet: "bg-muted-foreground" }

// A dot for whose turn it is, a check once finished and a moon while snoozed.
function Mark(props: { tone: PageHead["tone"] }) {
  const drawn = () => (props.tone === "finished" || props.tone === "snoozed" ? props.tone : null)
  return (
    <span data-status-dot class="inline-flex shrink-0" aria-hidden="true">
      <Show
        when={drawn()}
        fallback={<span class={`size-2 rounded-full ${DOT[props.tone as keyof typeof DOT]}`} />}
      >
        {(shape) => (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            class="size-3 fill-none stroke-current stroke-2"
            classList={{ "text-state-active": shape() === "finished" }}
          >
            <path
              d={
                shape() === "finished"
                  ? "m5 12 5 5 9-10"
                  : "M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10Z"
              }
            />
          </svg>
        )}
      </Show>
    </span>
  )
}

export function PageBar(props: { head: PageHead; around: Neighbours; menu: unknown }) {
  return (
    <header class="page-bar page-single">
      <div class="relative flex min-h-14 items-center gap-1 sm:gap-3">
        <a
          href={homeHref()}
          aria-label="All threads"
          class="page-bar-nav web-chrome inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1.5 text-ui font-semibold text-foreground no-underline"
        >
          <Icon name="back" />
          <span class="hidden items-center gap-1.5 sm:inline-flex">
            <Orb size={16} />
            Threadwrangler
          </span>
        </a>
        <div class="flex min-w-0 flex-1 flex-col items-start sm:flex-row sm:items-center sm:gap-3">
          <p
            class="flex max-w-full items-center gap-1.5 whitespace-nowrap text-small font-semibold sm:h-6 sm:shrink-0 sm:rounded-pill sm:bg-muted sm:px-2.5 sm:text-caption sm:font-normal"
            classList={{
              "text-agent-ink": props.head.tone === "needs",
              "text-foreground": props.head.tone !== "needs",
            }}
          >
            <Mark tone={props.head.tone} />
            <span class="truncate">{props.head.status}</span>
            <Show when={props.head.time}>
              <span class="hidden sm:inline">· {props.head.time}</span>
            </Show>
          </p>
          <p
            class="w-full min-w-0 truncate text-caption text-muted-foreground sm:w-auto sm:flex-1"
            data-session
            title={props.head.owner}
          >
            {props.head.session}
            <Show when={props.head.project}>
              <span class="hidden sm:inline"> · {props.head.project}</span>
            </Show>
            <Show when={props.head.sessionState}> · {props.head.sessionState}</Show>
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
