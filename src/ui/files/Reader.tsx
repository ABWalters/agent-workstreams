// The full-screen reader: one attached file over everything, the window scrolling it. Markdown and
// text render through the page's own block, so comments, comments and change marks work as there.
import type { FileDetail, FileEntry, TreeNode } from "@status-hub/contract"
import {
  createMemo,
  createSignal,
  For,
  type JSX,
  onCleanup,
  onMount,
  Show,
  useContext,
} from "solid-js"
import { Portal } from "solid-js/web"
import type { Actions } from "../actions.ts"
import { BlockFrame } from "../BlockFrame.tsx"
import type { Mark } from "../changes.ts"
import { Sheet } from "../components/Sheet.tsx"
import { clock } from "../components/Updates.tsx"
import { Icon } from "../components/ui.tsx"
import type { Drafts } from "../drafts.ts"
import { revealElement } from "../reveal.ts"
import type { PageUi } from "../target.ts"
import { createFileDetail, rawUrl } from "./detail.ts"
import { FileRows, FilesContext } from "./FileRows.tsx"
import { KIND, notice } from "./words.ts"

type Props = {
  workstream: string
  file: string
  files: FileEntry[]
  stamp: unknown
  actions: Actions
  drafts: Drafts
  ui: PageUi
  coarse: boolean
  shellBox: boolean
  finished: boolean
  // The page's Send, where the shell does not have it.
  foot?: JSX.Element
  onClose: () => void
  onRead: () => void
}

const textOf = (node: TreeNode): string =>
  typeof node.value === "string" ? node.value : (node.children ?? []).map(textOf).join("")

export function Reader(props: Props) {
  const page = useContext(FilesContext)
  const { shown, missing } = createFileDetail(
    props.workstream,
    () => props.file,
    () => props.stamp,
    () => props.onRead(),
  )
  const [list, setList] = createSignal(false)
  const entry = () => shown()?.file ?? props.files.find((f) => f.id === props.file)
  const headings = createMemo(() =>
    (shown()?.block?.tree.children ?? []).filter((n) => n.type === "heading" && n.depth !== 1),
  )
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      // A popover or sheet takes Escape first.
      if (list() || props.ui.open() || props.drafts.state().compose) return
      props.onClose()
    }
    document.addEventListener("keydown", onKey)
    onCleanup(() => document.removeEventListener("keydown", onKey))
  })
  // Links inside a file are written from its own folder.
  const look = () => {
    const path = entry()?.path ?? ""
    const base = path.slice(0, path.lastIndexOf("/") + 1)
    return { files: props.files, base, inFile: true }
  }
  const open = (id: string) => page?.open(id)
  const pick = (id: string) => {
    setList(false)
    open(id)
  }

  // A heading or footnote link moves within the file. The address stays the file's own, so it
  // neither closes the reader nor adds a step to Back.
  const jump = (e: MouseEvent) => {
    const link = (e.target as Element).closest?.('a[href^="#"]')
    if (!link || link.hasAttribute("data-file-row")) return
    e.preventDefault()
    const id = decodeURIComponent((link.getAttribute("href") as string).slice(1))
    revealElement(id)
    document.getElementById(id)?.scrollIntoView?.({ block: "start" })
  }

  return (
    <Portal>
      {/* Not a dialog role: taps inside one are its own, and here they start comments. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: it only catches the clicks of the links inside */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Enter on a link is a click */}
      <section class="reader" data-reader aria-label={entry()?.title} onClick={jump}>
        <div class="reader-bar">
          <button
            type="button"
            class="reader-tool"
            aria-label="Close the file"
            onClick={props.onClose}
          >
            <Icon name="x" class="size-5" />
          </button>
          <span class="min-w-0 flex-1 truncate text-ui font-medium">{entry()?.title}</span>
          <button
            type="button"
            class="reader-tool"
            aria-label="All files"
            onClick={() => setList(true)}
          >
            <Icon name="files" class="size-5" />
          </button>
        </div>
        <Show when={headings().length > 1}>
          <nav class="reader-outline" aria-label="In this file">
            <For each={headings()}>
              {(h) => (
                <button
                  type="button"
                  class="block w-full cursor-pointer truncate py-1.5 text-left text-small text-muted-foreground hover:text-foreground"
                  onClick={() => document.getElementById(String(h.id))?.scrollIntoView?.()}
                >
                  {textOf(h)}
                </button>
              )}
            </For>
          </nav>
        </Show>
        <div class="reader-doc">
          <Show when={entry()} fallback={<p class="mt-8 text-muted-foreground">No such file.</p>}>
            {(file) => (
              <>
                <p class="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-caption text-muted-foreground">
                  <span>{KIND[file().kind]}</span>
                  <Show when={file().state === "ok"}>
                    <span>Updated {clock(file().changedAt)}</span>
                  </Show>
                  <Show when={file().format !== "markdown" || file().state === "deleted"}>
                    <span>Read only</span>
                  </Show>
                  <code class="min-w-0 break-all">{file().path}</code>
                </p>
                <Show when={notice(file())}>
                  {(n) => (
                    <p class="mt-3 rounded-md bg-muted px-3 py-2 text-small" role="status">
                      <b>{n().head}</b> {n().rest}
                    </p>
                  )}
                </Show>
              </>
            )}
          </Show>
          <Show when={missing()}>
            <p class="mt-6 text-muted-foreground">The file could not be loaded.</p>
          </Show>
          <FilesContext.Provider value={{ look, open }}>
            <Show when={shown()}>{(d) => <Body detail={d()} {...props} />}</Show>
          </FilesContext.Provider>
        </div>
        <div class="reader-foot">{props.foot}</div>
        <Show when={list()}>
          <Sheet label="Files" onClose={() => setList(false)}>
            <div class="pb-4">
              <FilesContext.Provider value={{ look, open: pick }}>
                <FileRows files={props.files} />
              </FilesContext.Provider>
            </div>
          </Sheet>
        </Show>
      </section>
    </Portal>
  )
}

function Body(props: Props & { detail: FileDetail }) {
  const file = () => props.detail.file
  const src = () => rawUrl(props.workstream, file().id, file().version)
  const mark = (): Mark | undefined => {
    const before = props.detail.before
    if (!before) return undefined
    const { id, version } = file()
    return { id, version, kind: "updated", read: false, badge: "shown", before }
  }
  return (
    <Show
      when={props.detail.block}
      fallback={
        <Show
          when={file().format === "pdf"}
          fallback={<img class="file-picture" src={src()} alt={file().title} />}
        >
          <a class="md-link mt-6 inline-block" href={src()} target="_blank" rel="noreferrer">
            Open the PDF
          </a>
        </Show>
      }
    >
      {(block) => (
        <div class={props.detail.before ? "mt-10" : "mt-4"}>
          <BlockFrame
            workstream={props.workstream}
            block={block()}
            assetUrl={() => ""}
            actions={props.actions}
            drafts={props.drafts}
            ui={props.ui}
            coarse={props.coarse}
            shellBox={props.shellBox}
            mark={mark()}
            readOnly={props.finished || file().format !== "markdown" || file().state === "deleted"}
          />
        </div>
      )}
    </Show>
  )
}
