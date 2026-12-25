// An earlier version of a page, read only: the blocks as they were, each with the comments that were
// on it. Nothing here answers, ticks or sends; the live page is one link back.

import { createResource, For, Show } from "solid-js"
import type { Actions } from "./actions.ts"
import { getArchive } from "./api.ts"
import { CommentEntry } from "./components/Comments.tsx"
import { PictureSizesContext } from "./components/picture-sizes.ts"
import { clock } from "./components/Updates.tsx"
import { Icon } from "./components/ui.tsx"
import { pageHref } from "./panel.ts"
import { Blocks } from "./render/Tree.tsx"
import { TopBar } from "./Shell.tsx"

const readOnly: Actions = {
  answer: () => ({ choice: [], text: "", locked: true, draft: false }),
  pick: () => {},
  other: () => {},
  setText: () => {},
  done: () => ({ on: false, locked: true, draft: false }),
  toggleDone: () => {},
}

const REASON = {
  reset: "replaced by a new version",
  removed: "removed from the page",
  settled: "answered",
}

export function ArchivePage(props: { id: string; archive: string }) {
  const [view] = createResource(
    () => [props.id, props.archive] as const,
    ([id, archive]) => getArchive(id, archive),
  )
  const assetUrl = (name: string) => `/api/threads/${encodeURIComponent(props.id)}/assets/${name}`
  return (
    <PictureSizesContext.Provider value={() => view()?.sizes}>
      <TopBar column />
      <Show
        when={view()}
        fallback={<p class="px-8 py-6 text-small text-muted-foreground">Loading…</p>}
      >
        {(v) => (
          <div class="page-single pb-6">
            <div class="page-column min-w-0">
              <a
                href={pageHref(props.id)}
                class="inline-flex items-center gap-1 text-ui font-medium text-muted-foreground no-underline"
              >
                <Icon name="back" /> Back to the page
              </a>
              <h1 class="mt-3.5 font-serif text-title font-medium tracking-tight text-foreground">
                {v().thread.title}
              </h1>
              <p class="mt-3 text-small text-muted-foreground">
                Earlier version from {clock(v().archive.at)}, {REASON[v().archive.reason]}. Read
                only.
              </p>
              <div class="mt-8 flex flex-col gap-8">
                <For each={v().blocks}>
                  {(entry) => (
                    <section data-block={entry.block.id} class="min-w-0">
                      <Blocks
                        node={entry.block.tree}
                        ctx={{
                          thread: props.id,
                          block: entry.block,
                          actions: readOnly,
                          assetUrl,
                        }}
                      />
                      <Show when={entry.comments.length > 0}>
                        <div class="mt-3">
                          <div class="divide-y divide-border rounded-md border border-border bg-card">
                            <For each={entry.comments}>
                              {(c) => <CommentEntry comment={{ ...c, status: "current" }} />}
                            </For>
                          </div>
                        </div>
                      </Show>
                    </section>
                  )}
                </For>
              </div>
            </div>
          </div>
        )}
      </Show>
    </PictureSizesContext.Provider>
  )
}
