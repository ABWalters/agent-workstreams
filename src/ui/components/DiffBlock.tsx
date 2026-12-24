// A unified diff: one section per file with a status tag and +/- counts, folded when large, with
// the same line-number comment buttons as code. Paired removed and added lines get word marks.

import { diffAnchor } from "@status-hub/contract"
import { type DiffRun, lineText, wordDiff } from "@status-hub/core"
import {
  type DiffFileView,
  type DiffRowView,
  diffModel,
  patchText,
} from "@status-hub/pages/code-model"
import { createMemo, createResource, createSignal, For, Show } from "solid-js"
import { type LineComments, Toks } from "./CodeBlock.tsx"
import { CodeScroll, CodeShell, ToolButton } from "./CodeShell.tsx"
import { Icon } from "./ui.tsx"

const FOLD_ROWS = 400
const LOCKS =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock)$/
const TAGS: Record<string, string> = {
  added: "added",
  deleted: "deleted",
  renamed: "renamed",
  binary: "binary",
}

const rowCount = (f: DiffFileView) => f.hunks.reduce((n, h) => n + h.rows.length, 0)

// Word marks for the i-th removed line against the i-th added line of one change run.
function marks(rows: DiffRowView[]): Map<DiffRowView, DiffRun[]> {
  const out = new Map<DiffRowView, DiffRun[]>()
  for (let i = 0; i < rows.length; ) {
    const dels: DiffRowView[] = []
    const adds: DiffRowView[] = []
    while (rows[i]?.k === "d") dels.push(rows[i++] as DiffRowView)
    while (rows[i]?.k === "a") adds.push(rows[i++] as DiffRowView)
    if (dels.length === 0 && adds.length === 0) i++
    for (let j = 0; j < Math.min(dels.length, adds.length); j++) {
      const d = dels[j] as DiffRowView
      const a = adds[j] as DiffRowView
      const parts = wordDiff(lineText(d.x), lineText(a.x))
      const same = parts.filter((p) => p.kind === "same").reduce((n, p) => n + p.text.length, 0)
      const total = parts.reduce((n, p) => n + p.text.length, 0)
      if (total > 0 && same / total >= 0.4) {
        out.set(
          d,
          parts.filter((p) => p.kind !== "add"),
        )
        out.set(
          a,
          parts.filter((p) => p.kind !== "del"),
        )
      }
    }
  }
  return out
}

function FileView(props: { n: number; file: DiffFileView; open: boolean; lc?: LineComments }) {
  const [open, setOpen] = createSignal(props.open)
  const [shut, setShut] = createSignal<Set<number>>(new Set())
  const f = () => props.file
  const toggleHunk = (k: number) => {
    const next = new Set(shut())
    if (!next.delete(k)) next.add(k)
    setShut(next)
  }
  const tag = () =>
    f().status === "renamed"
      ? `renamed from ${f().oldPath}`
      : (TAGS[f().status] ?? (f().mode ? `mode ${f().mode}` : ""))
  return (
    <section class="diff-file" data-open={open() ? "" : undefined}>
      <button
        type="button"
        class="diff-fhead"
        aria-expanded={open()}
        onClick={() => setOpen(!open())}
      >
        <Icon name={open() ? "down" : "chev"} class="size-3.5" />
        <span class="diff-path">{f().path}</span>
        <Show when={tag()}>
          <span class="diff-tag">{tag()}</span>
        </Show>
        <span class="diff-add">+{f().adds}</span>
        <span class="diff-del">−{f().dels}</span>
      </button>
      <Show when={open()}>
        <CodeScroll>
          <For each={f().hunks}>
            {(h, k) => {
              const rows = createMemo(() => marks(h.rows))
              return (
                <>
                  <Show when={f().hunks.length > 1}>
                    <button type="button" class="diff-hunk" onClick={() => toggleHunk(k())}>
                      <Icon name={shut().has(k()) ? "chev" : "down"} class="size-3" />
                      {h.header}
                    </button>
                  </Show>
                  <Show when={!shut().has(k())}>
                    <For each={h.rows}>
                      {(r) => (
                        <Row
                          row={r}
                          parts={rows().get(r)}
                          anchor={diffAnchor(props.n, f().path, r.k === "d" ? -(r.o ?? 0) : r.n)}
                          lc={props.lc}
                        />
                      )}
                    </For>
                  </Show>
                </>
              )
            }}
          </For>
          <Show when={f().hunks.length === 0}>
            <p class="px-3 py-2 text-caption text-muted-foreground">No line changes.</p>
          </Show>
        </CodeScroll>
      </Show>
    </section>
  )
}

function Row(props: { row: DiffRowView; parts?: DiffRun[]; anchor: string; lc?: LineComments }) {
  const r = () => props.row
  const no = () => (r().k === "d" ? r().o : r().n)
  const sign = () => (r().k === "a" ? "+" : r().k === "d" ? "−" : " ")
  return (
    <div
      class="code-row diff-row"
      data-k={r().k}
      data-commented={props.lc?.commented().has(props.anchor) ? "" : undefined}
    >
      <Show
        when={r().k !== "m"}
        fallback={
          <>
            <span class="code-n" />
            <span class="code-t">{lineText(r().x)}</span>
          </>
        }
      >
        <button
          type="button"
          class="code-n"
          aria-label={`Comment on ${r().k === "d" ? "removed" : "new"} line ${no()}`}
          disabled={!props.lc}
          onClick={() => props.lc?.comment(props.anchor, lineText(r().x).slice(0, 500))}
        >
          {no()}
        </button>
        <span class="diff-sign">{sign()}</span>
        <span class="code-t">
          <Show when={props.parts} fallback={<Toks toks={r().x} />}>
            <For each={props.parts}>
              {(p) => (
                <span
                  class={
                    p.kind === "same" ? undefined : `diff-mark-${p.kind === "add" ? "a" : "d"}`
                  }
                >
                  {p.text}
                </span>
              )}
            </For>
          </Show>
        </span>
      </Show>
    </div>
  )
}

function startsOpen(f: DiffFileView, fold: string[], n: number, lc?: LineComments): boolean {
  const key = diffAnchor(n, f.path)
  const commented = [...(lc?.commented() ?? [])].some((a) => a === key || a.startsWith(`${key}:`))
  if (commented) return true
  if (rowCount(f) > FOLD_ROWS || LOCKS.test(f.path)) return false
  return !fold.some((p) => f.path.startsWith(p))
}

export function DiffBlock(props: {
  n: number
  title?: string
  fold: string[]
  files: DiffFileView[]
  lc?: LineComments
}) {
  const [all, setAll] = createSignal<"auto" | "open" | "shut">("auto")
  const adds = () => props.files.reduce((n, f) => n + f.adds, 0)
  const dels = () => props.files.reduce((n, f) => n + f.dels, 0)
  const text = () => patchText(props.files)
  return (
    <CodeShell
      title={props.title ?? "Diff"}
      note={`${props.files.length} ${props.files.length === 1 ? "file" : "files"} +${adds()} −${dels()}`}
      copy={text}
      copyLabel="Copy patch"
      wraps={props.files.every((f) => /\.(md|mdx|markdown|txt)$/i.test(f.path))}
      tools={
        <ToolButton
          icon={all() === "shut" ? "unfold" : "fold"}
          label={all() === "shut" ? "Unfold all" : "Fold all"}
          onClick={() => setAll(all() === "shut" ? "open" : "shut")}
        />
      }
    >
      <For each={props.files}>
        {(f) => (
          <Show when={all()} keyed>
            {(mode) => (
              <FileView
                n={props.n}
                file={f}
                open={
                  mode === "auto" ? startsOpen(f, props.fold, props.n, props.lc) : mode === "open"
                }
                lc={props.lc}
              />
            )}
          </Show>
        )}
      </For>
    </CodeShell>
  )
}

// A <Diff file=> block: the hub stored the file as an asset; parse it here with the shared parser.
export function DiffAsset(props: {
  n: number
  src?: string
  title?: string
  fold: string[]
  lc?: LineComments
}) {
  const [files] = createResource(
    () => props.src,
    async (src) => {
      const res = await fetch(src)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return diffModel(await res.text())
    },
  )
  return (
    <Show
      when={files()}
      fallback={
        <p class="my-3 text-small text-muted-foreground">
          {files.error
            ? "This diff could not be loaded."
            : props.src
              ? "Loading diff…"
              : "Open the page to see this diff."}
        </p>
      }
    >
      {(f) => (
        <DiffBlock n={props.n} title={props.title} fold={props.fold} files={f()} lc={props.lc} />
      )}
    </Show>
  )
}
