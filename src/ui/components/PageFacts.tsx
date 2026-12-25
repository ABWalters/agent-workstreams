// The head of a page's ⋯ menu: its session, since when it has its status, its summary, and the way
// to the earlier version.
import type { PageHead } from "@threadwrangler/core"
import { Show } from "solid-js"
import { pageHref } from "../panel.ts"

export function PageFacts(props: { thread: string; head: PageHead }) {
  return (
    <div class="mb-1.5 border-b border-border pb-1.5">
      <div class="flex flex-col gap-0.5 px-3 py-1.5 text-small text-muted-foreground">
        <b class="font-semibold text-foreground">{props.head.owner}</b>
        <span>{props.head.since}</span>
        <Show when={props.head.summary}>
          <span>{props.head.summary}</span>
        </Show>
      </div>
      <Show when={props.head.earlier}>
        {(archive) => (
          <a
            role="menuitem"
            data-fact="earlier"
            href={pageHref(props.thread, `archive=${archive().id}`)}
            class="shelf-item no-underline"
          >
            Earlier version
            <small>
              {archive().blocks} {archive().blocks === 1 ? "block" : "blocks"}
            </small>
          </a>
        )}
      </Show>
    </div>
  )
}
