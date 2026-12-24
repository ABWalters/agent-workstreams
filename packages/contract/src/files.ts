// Files an agent attached to a workstream, as the clients see them.
import type { BlockView } from "./types.ts"

export const FILE_KINDS = ["plan", "decision", "finding", "other"] as const
export type FileKind = (typeof FILE_KINDS)[number]

export type FileFormat = "markdown" | "text" | "image" | "pdf"

// Why the copy shown is not the file as it is now. "refused" is a file the hub may no longer read.
export type FileState = "ok" | "deleted" | "too-large" | "refused"

export type FileEntry = {
  // "file:" and a hash of the path. A comment on the file names it as its block.
  id: string
  // Relative to the repo root.
  path: string
  title: string
  kind: FileKind
  format: FileFormat
  state: FileState
  // The worktree it was attached from is gone: this is the same path in the main checkout.
  fromMain: boolean
  unread: "new" | "updated" | null
  // When the copy's content last changed, and since when the file has been in `state`.
  changedAt: string
  stateAt: string | null
  version: number
}

export type FileDetail = {
  file: FileEntry
  // Markdown and text as a block to render; a picture or PDF has none.
  block?: BlockView
  // The block as the user last read it, when it differs.
  before?: BlockView
}

export const isFileId = (id: string): boolean => /^file:[a-f0-9]{12}$/.test(id)
