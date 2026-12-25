// The words a file row and the reader say about a file.
import type { FileEntry } from "@threadwrangler/contract"
import { clock } from "./clock.ts"

export const FILE_KIND: Record<FileEntry["kind"], string> = {
  plan: "Plan",
  decision: "Decision",
  finding: "Finding",
  other: "File",
}

const GONE = {
  deleted: "Deleted",
  "too-large": "Too large to show since",
  refused: "No longer readable since",
}

export function fileSubline(file: FileEntry): string {
  if (file.state !== "ok") {
    return `${GONE[file.state]} ${clock(file.stateAt ?? file.changedAt)}, last copy kept`
  }
  if (file.fromMain) return `${FILE_KIND[file.kind]}, now from the main checkout`
  if (file.unread === "updated") return `${FILE_KIND[file.kind]}, changed since you read it`
  return `${FILE_KIND[file.kind]}, ${clock(file.changedAt)}`
}

// What the reader says above a file that is not as the repo has it now.
export function fileNotice(file: FileEntry): { head: string; rest: string } | null {
  if (file.state === "ok") {
    if (!file.fromMain) return null
    return {
      head: "Its worktree was removed.",
      rest: "This is the file at the same path in the main checkout.",
    }
  }
  const at = clock(file.stateAt ?? file.changedAt)
  const last = `This is the last copy, from ${clock(file.changedAt)}.`
  if (file.state === "deleted") return { head: `Deleted from the repo at ${at}.`, rest: last }
  if (file.state === "too-large") {
    return { head: "Now over 1 MB, too large to show.", rest: last }
  }
  return { head: `The server may no longer read it, since ${at}.`, rest: last }
}
