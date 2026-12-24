// The file a page's reader shows: read when it opens and again with the page, and marked read when
// the reader leaves it.
import type { BlockView, FileDetail } from "@threadwrangler/contract"
import type { Mark } from "./changes.ts"
import type { TransportPort } from "./transport.ts"

export type OpenFile = {
  id: string
  // Null while it is read, or when it could not be.
  detail: FileDetail | null
  missing: boolean
}

// What changed in a file since it was last read, as the mark its block shows.
export function fileMark(detail: FileDetail): Mark | undefined {
  const { before, file } = detail
  if (!before) return undefined
  const { id, version } = file
  return { id, version, kind: "updated", read: false, badge: "shown", before }
}

export function createPageFiles(options: {
  thread: string
  transport: Pick<TransportPort, "getFile" | "markFileRead">
  changed: () => void
  // The hub took a read: the page's rows are out of date.
  marked: () => void
}) {
  const { thread, transport, changed } = options
  let shown: OpenFile | null = null
  let reads = 0

  const markRead = () => {
    const file = shown?.detail?.file
    if (file?.unread) {
      void transport.markFileRead(thread, file.id, file.version).then(options.marked, () => {})
    }
  }

  async function read() {
    const at = shown
    if (!at) return
    const n = ++reads
    const fresh = await transport.getFile(thread, at.id).catch(() => null)
    if (n !== reads || shown?.id !== at.id) return
    const held = shown.detail
    // Keeping the object keeps the discussion and the fold state as they are.
    const same = held && (!fresh || JSON.stringify(held) === JSON.stringify(fresh))
    const detail = same ? held : fresh
    if (detail === held && shown.missing === !detail) return
    shown = { id: at.id, detail, missing: !detail }
    changed()
  }

  const show = (next: OpenFile | null) => {
    markRead()
    reads++
    shown = next
    changed()
  }

  return {
    shown: () => shown,
    // The open file's own block, which takes comments like a block of the page.
    block: (): BlockView | undefined => shown?.detail?.block,
    open(id: string) {
      if (shown?.id === id) return
      show({ id, detail: null, missing: false })
      void read()
    },
    close() {
      if (shown) show(null)
    },
    refresh: () => void read(),
    leave: markRead,
  }
}
