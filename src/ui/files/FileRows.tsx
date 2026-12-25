// The compact marker of an attached file: a row of its own, joined with its neighbours, or a link
// inside a sentence. Never a preview.
import type { FileEntry } from "@threadwrangler/contract"
import { fileSubline, type Lookup, textRuns } from "@threadwrangler/core"
import { createContext, For, Show, useContext } from "solid-js"
import { Icon } from "../components/ui.tsx"
import { fileHash } from "./words.ts"
import "./files.css"

export type Files = { look: () => Lookup; open: (id: string) => void }

// Absent where files are not offered (cards, archives): paths stay plain text there.
export const FilesContext = createContext<Files>()
export const useFiles = () => useContext(FilesContext)

export function FileRows(props: { files: FileEntry[] }) {
  const open = useFiles()
  return (
    <div class="file-rows">
      <For each={props.files}>
        {(file) => (
          <button
            type="button"
            class="file-row"
            classList={{ unread: !!file.unread, gone: file.state === "deleted" }}
            data-file-row={file.id}
            onClick={(e) => {
              e.stopPropagation()
              open?.open(file.id)
            }}
          >
            <Icon name={file.kind} class="size-5 text-muted-foreground" />
            <span class="min-w-0">
              <span class="file-title">{file.title}</span>
              <span class="file-sub">{fileSubline(file)}</span>
            </span>
            <Show when={file.unread} fallback={<span />}>
              <span class="file-badge">{file.unread === "new" ? "New" : "Updated"}</span>
            </Show>
            <Icon name="reader" class="size-4 text-muted-foreground" />
          </button>
        )}
      </For>
    </div>
  )
}

export function FileLink(props: { file: FileEntry }) {
  const open = useFiles()
  return (
    <a
      class="file-link"
      href={fileHash(props.file.id)}
      data-file-row={props.file.id}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        open?.open(props.file.id)
      }}
    >
      <Icon name={props.file.kind} class="size-3.5" />
      {props.file.title}
      <Show when={props.file.unread}>
        <i role="img" aria-label={props.file.unread === "new" ? "new" : "updated"} />
      </Show>
    </a>
  )
}

export function FileText(props: { value: string }) {
  const files = useFiles()
  return (
    <Show when={files?.look().files.length} fallback={props.value}>
      <For each={textRuns(props.value, (files as Files).look())}>
        {(run) => ("file" in run ? <FileLink file={run.file} /> : run.text)}
      </For>
    </Show>
  )
}
