// One file as the hub has it, read again when the page is, and marked read when the reader leaves.
import type { FileDetail } from "@status-hub/contract"
import { createEffect, createResource, on, onCleanup } from "solid-js"

const base = (workstream: string, file: string) =>
  `/api/workstreams/${encodeURIComponent(workstream)}/files/${encodeURIComponent(file)}`

export const rawUrl = (workstream: string, file: string, version: number) =>
  `${base(workstream, file)}/raw?v=${version}`

export function createFileDetail(
  workstream: string,
  file: () => string,
  // Changes when the page is read again.
  stamp: () => unknown,
  onRead: () => void,
) {
  const [detail] = createResource(
    () => [file(), stamp()] as const,
    async ([id], { value }): Promise<FileDetail | null> => {
      const same = value?.file.id === id ? value : null
      try {
        const res = await fetch(base(workstream, id))
        if (!res.ok) return same
        const next = (await res.json()) as FileDetail
        // Keeping the object keeps an open popover and the fold state as they are.
        return same && JSON.stringify(same) === JSON.stringify(next) ? same : next
      } catch {
        return same
      }
    },
  )
  const shown = () => (detail.latest?.file.id === file() ? detail.latest : undefined)

  let seen: FileDetail["file"] | null = null
  const read = () => {
    const was = seen
    seen = null
    if (!was?.unread) return
    void fetch(`${base(workstream, was.id)}/read`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ version: was.version }),
    }).then(onRead, () => {})
  }
  createEffect(on(file, read, { defer: true }))
  createEffect(() => {
    const now = shown()?.file
    if (now) seen = now
  })
  onCleanup(read)
  return { shown, missing: () => detail.latest === null && !detail.loading }
}
