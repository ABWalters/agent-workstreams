// The shapes of a code fence and a diff as a block's tree stores them. Tokens are plain strings or
// [kind, text] pairs; a client puts them on screen as text, so nothing here is ever markup.

export type Tok = string | [string, string]
export const tokText = (t: Tok): string => (typeof t === "string" ? t : t[1])

export type DiffStatus = "added" | "deleted" | "renamed" | "modified" | "binary"
export type DiffRowView = { k: "c" | "a" | "d" | "m"; x: Tok[]; o?: number; n?: number }
export type DiffHunkView = { header: string; context: string; rows: DiffRowView[] }
export type DiffFileView = {
  path: string
  oldPath: string
  status: DiffStatus
  similarity?: number
  mode?: string
  adds: number
  dels: number
  hunks: DiffHunkView[]
}
