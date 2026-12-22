// What the user last read of a workstream, in <workstream>/reads.json. It is shared by every device.
// No file means the page was never opened. The text kept here is bounded (hub/reads.ts).
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { writeAtomic } from "./store.ts"

export type Snapshot = { version: number; mdx: string; at: string }

// A change already read, kept for its lasting mark and for "mark unread".
export type ReadMark = {
  kind: "new" | "updated" | "removed"
  changedAt: string
  before: Snapshot | null
}

export type ReadRecord = {
  blocks: Record<string, Snapshot>
  marks: Record<string, ReadMark>
  // Block ids in page order, removed ones kept at their old place.
  order: string[]
}

const file = (dir: string) => join(dir, "reads.json")

export function loadReads(dir: string): ReadRecord | null {
  if (!existsSync(file(dir))) return null
  try {
    const raw = JSON.parse(readFileSync(file(dir), "utf8")) as ReadRecord
    return { blocks: raw.blocks ?? {}, marks: raw.marks ?? {}, order: raw.order ?? [] }
  } catch (error) {
    console.error(`status-hub: skipping damaged reads.json: ${(error as Error).message}`)
    return null
  }
}

export function saveReads(dir: string, record: ReadRecord): void {
  writeAtomic(file(dir), `${JSON.stringify(record)}\n`)
}
