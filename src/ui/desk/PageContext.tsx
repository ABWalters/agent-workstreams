// The right pane beside an open page: what needs you here, what changed, and the session's other
// workstreams. Below 1280 px it is not shown, and the page's numbered stops stand in.
import type { HomeEntry, PageSession } from "@status-hub/contract"
import { type AttentionItem, deskRow, sameSession, sessionLabel } from "@status-hub/core"
import { For, Show } from "solid-js"
import type { Changes } from "../changes.ts"
import { jumpToBlock, showChange } from "../components/jump.ts"
import { Orb } from "../components/Orb.tsx"
import { pageHref } from "./route.ts"

export function PageContext(props: {
  id: string
  session: PageSession | null
  items: AttentionItem[]
  changes: Changes
  entries: HomeEntry[]
}) {
  const stops = () => props.items.filter((i) => i.kind === "question" || i.kind === "action")
  const changed = () => props.changes.unread()
  const others = () => sameSession(props.entries, props.id)
  const label = () => sessionLabel(props.session)
  return (
    <aside class="desk-pane desk-right" aria-label="About this page">
      <div class="desk-bar" />
      <div class="desk-scroll flex flex-col gap-7 px-5 py-5">
        <section>
          <h2 class="text-ui font-semibold">Needs you on this page</h2>
          <ol class="desk-list">
            <For each={stops()}>
              {(item, i) => (
                <li>
                  <button
                    type="button"
                    class="desk-item"
                    onClick={() => jumpToBlock(item.block, item.question)}
                  >
                    <span class="stop-num">{i() + 1}</span>
                    <span class="min-w-0 flex-1">{item.label}</span>
                  </button>
                </li>
              )}
            </For>
          </ol>
          <Show when={stops().length === 0}>
            <p class="mt-2 text-small text-muted-foreground">Nothing.</p>
          </Show>
        </section>
        <Show when={changed().length > 0}>
          <section class="flex items-baseline gap-3">
            <h2 class="min-w-0 flex-1 text-ui font-semibold">
              {changed().length === 1 ? "1 change" : `${changed().length} changes`} since you read
              it
            </h2>
            <button
              type="button"
              class="text-link text-small"
              onClick={() => {
                const first = changed()[0]
                if (first) showChange(first.id, first.kind === "removed")
              }}
            >
              Show
            </button>
          </section>
        </Show>
        <section>
          <h2 class="text-ui font-semibold">{label().name}</h2>
          <Show when={label().state}>
            <p class="mt-1 text-small text-muted-foreground">{label().state}</p>
          </Show>
          <Show when={others().length > 0}>
            <p class="mt-3 text-small text-muted-foreground">Also in this session</p>
            <ul class="desk-list">
              <For each={others()}>
                {(entry) => (
                  <li>
                    <a href={pageHref(deskRow(entry).id)} class="desk-item">
                      <Orb size={24} id={entry.workstream.id} state={deskRow(entry).orb} />
                      <span class="min-w-0 flex-1">
                        <span class="block font-medium">{entry.workstream.title}</span>
                        <span class="block truncate text-small text-muted-foreground">
                          {deskRow(entry).line}
                        </span>
                      </span>
                    </a>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>
      </div>
    </aside>
  )
}
