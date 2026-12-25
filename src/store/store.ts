// Plain files under one root: <root>/<thread>/{page.json, blocks/<id>.mdx, events.jsonl,
// assets/}. No database. Every whole-file write goes to a temp file and is renamed into place, so a
// crash leaves the previous file. A damaged file is logged and skipped where one bad file should
// not stop the others (an unreadable thread, a torn events.jsonl line, a corrupt batch).
import {
  appendFileSync,
  closeSync,
  existsSync,
  fstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  rmSync,
} from "node:fs"
import { join } from "node:path"
import type { Archive, Batch, HubEvent, Response, Thread } from "@threadwrangler/contract"
import {
  ASSET_NAME,
  type HubStore,
  type Page,
  type ReadRecord,
  storeHtml,
  storeUpload,
} from "@threadwrangler/rules"
import { importAsset, saveTo } from "../hub/assets.ts"
import { readJsonFile, writeJsonFile } from "../settings/file.ts"
import { writeAtomic } from "./atomic.ts"
import { loadReads, saveReads } from "./reads.ts"

export { writeAtomic } from "./atomic.ts"
export type { Page }

function parseLine<T>(what: string, text: string): T | undefined {
  try {
    return JSON.parse(text) as T
  } catch {
    console.error(`threadwrangler: skipping an unreadable ${what}`)
    return undefined
  }
}

export class Store implements HubStore {
  constructor(readonly root: string) {
    mkdirSync(root, { recursive: true })
  }

  dir(id: string): string {
    return join(this.root, id)
  }

  // Deletes the thread's whole directory. The caller has checked the id and the consent.
  removeThread(id: string): void {
    rmSync(this.dir(id), { recursive: true, force: true })
  }

  has(id: string): boolean {
    return existsSync(join(this.dir(id), "page.json"))
  }

  // The threads whose page can be read. A page that is missing or damaged is logged and left
  // out, so one bad thread does not stop the others from listing or starting.
  listIds(): string[] {
    return readdirSync(this.root, { withFileTypes: true })
      .filter((e) => e.isDirectory() && this.has(e.name))
      .filter((e) => {
        try {
          this.readPage(e.name)
          return true
        } catch (error) {
          console.error(`threadwrangler: skipping ${e.name}: ${(error as Error).message}`)
          return false
        }
      })
      .map((e) => e.name)
  }

  // Pages written before versions existed get them here: a block's version is 1 and its
  // timestamps come from its existing ones. Throws when the page is not a page.
  readPage(id: string): Page {
    const page = JSON.parse(readFileSync(join(this.dir(id), "page.json"), "utf8")) as Page
    if (typeof page?.id !== "string" || !Array.isArray(page.blocks)) {
      throw new Error("page.json is not a thread page")
    }
    page.blocks = page.blocks.map((b) => {
      const at = b.changed ?? b.since ?? page.updatedAt
      return {
        ...b,
        createdAt: b.createdAt ?? b.since ?? page.createdAt,
        updatedAt: b.updatedAt ?? at,
        version: b.version ?? 1,
      }
    })
    return page
  }

  writePage(page: Page): void {
    const dir = this.dir(page.id)
    mkdirSync(join(dir, "blocks"), { recursive: true })
    writeAtomic(join(dir, "page.json"), `${JSON.stringify(page, null, 2)}\n`)
  }

  readBlock(id: string, block: string): string | undefined {
    const path = join(this.dir(id), "blocks", `${block}.mdx`)
    return existsSync(path) ? readFileSync(path, "utf8") : undefined
  }

  writeBlock(id: string, block: string, mdx: string): void {
    this.blockFile(id, `${block}.mdx`, mdx)
  }

  private blockFile(id: string, name: string, mdx: string): void {
    const dir = join(this.dir(id), "blocks")
    mkdirSync(dir, { recursive: true })
    writeAtomic(join(dir, name), mdx)
  }

  removeBlock(id: string, block: string): void {
    rmSync(join(this.dir(id), "blocks", `${block}.mdx`), { force: true })
  }

  readArchives(id: string): Archive[] {
    return this.readJsonDir<Archive>(join(this.dir(id), "archive"), "archive")
  }

  writeArchive(id: string, archive: Archive): void {
    const dir = join(this.dir(id), "archive")
    mkdirSync(dir, { recursive: true })
    writeAtomic(join(dir, `${archive.id}.json`), `${JSON.stringify(archive, null, 2)}\n`)
  }

  // Appends one event. A line torn by a crash has no newline at its end; one is added first, so
  // the new event starts on its own line and the torn one is skipped on read.
  appendEvent(id: string, event: HubEvent): void {
    const path = join(this.dir(id), "events.jsonl")
    const prefix = endsWithNewline(path) ? "" : "\n"
    appendFileSync(path, `${prefix}${JSON.stringify(event)}\n`)
  }

  // Drops the events that match, rewriting the log. Used to undo a batch before its wake.
  removeEvents(id: string, drop: (event: HubEvent) => boolean): void {
    const kept = this.readEvents(id).filter((event) => !drop(event))
    writeAtomic(
      join(this.dir(id), "events.jsonl"),
      kept.map((event) => `${JSON.stringify(event)}\n`).join(""),
    )
  }

  // Batch records written by an earlier version may lack fields added since (responses, wake, the
  // prompt). They are filled in here; a record with no id, thread or state is skipped.
  readBatches(id: string): Batch[] {
    const dir = join(this.dir(id), "batches")
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .flatMap((name) => {
        const raw = parseLine<unknown>(`batch ${name}`, readFileSync(join(dir, name), "utf8"))
        const batch = raw === undefined ? undefined : normalizeBatch(raw)
        if (!batch) {
          console.error(`threadwrangler: skipping damaged batch ${name}`)
          return []
        }
        return [batch]
      })
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(numbered())
  }

  writeBatch(batch: Batch): void {
    const dir = join(this.dir(batch.thread), "batches")
    mkdirSync(dir, { recursive: true })
    writeAtomic(join(dir, `${batch.id}.json`), `${JSON.stringify(batch, null, 2)}\n`)
  }

  // Every readable event in order. A line that does not parse is skipped.
  readEvents(id: string): HubEvent[] {
    const path = join(this.dir(id), "events.jsonl")
    if (!existsSync(path)) return []
    return readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => line.length > 0)
      .flatMap((line) => {
        const event = parseLine<HubEvent>("event line", line)
        return event === undefined ? [] : [event]
      })
  }

  assetDir(id: string): string {
    return join(this.dir(id), "assets")
  }

  // The path of a stored asset.
  asset(id: string, name: string): string | undefined {
    const path = `${this.assetDir(id)}/${name}`
    return ASSET_NAME.test(name) && existsSync(path) ? path : undefined
  }

  assetBytes(id: string, name: string): Uint8Array | undefined {
    const path = this.asset(id, name)
    return path ? readFileSync(path) : undefined
  }

  hasAsset(id: string, name: string): boolean {
    return existsSync(`${this.assetDir(id)}/${name}`)
  }

  uploadAsset(id: string, name: string, base64: string): string {
    return storeUpload(saveTo(this.assetDir(id)), name, base64)
  }

  htmlAsset(id: string, body: string): string {
    return storeHtml(saveTo(this.assetDir(id)), body)
  }

  importAsset(id: string, file: string): string {
    return importAsset(this.assetDir(id), file)
  }

  tidyStartedAt(now: number): number {
    const path = join(this.root, "tidy.json")
    const kept = readJsonFile<{ startedAt: number }>(path).startedAt
    if (typeof kept === "number") return kept
    writeJsonFile(path, { startedAt: now })
    return now
  }

  loadReads(id: string): ReadRecord | null {
    return loadReads(this.dir(id))
  }

  saveReads(id: string, record: ReadRecord): void {
    saveReads(this.dir(id), record)
  }

  private readJsonDir<T>(dir: string, what: string): T[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .flatMap((name) => {
        const value = parseLine<T>(`${what} file ${name}`, readFileSync(join(dir, name), "utf8"))
        return value === undefined ? [] : [value]
      })
      .sort((a, b) => (a as { id: string }).id.localeCompare((b as { id: string }).id))
  }
}

// Batches stored before numbers existed get the next free number in time order.
function numbered(): (batch: Batch) => Batch {
  let last = 0
  return (batch) => {
    last = typeof batch.seq === "number" ? Math.max(last, batch.seq) : last + 1
    return typeof batch.seq === "number" ? batch : { ...batch, seq: last }
  }
}

const BATCH_STATES = new Set(["held", "sent", "undelivered", "undone"])

// Fills in a batch record's missing fields with what the hub would have written, or returns
// undefined when the record cannot be identified at all.
function normalizeBatch(raw: unknown): Batch | undefined {
  if (typeof raw !== "object" || raw === null) return undefined
  const r = raw as Record<string, unknown>
  if (typeof r.id !== "string" || typeof r.thread !== "string") return undefined
  if (typeof r.state !== "string" || !BATCH_STATES.has(r.state)) return undefined
  const at = typeof r.at === "string" ? r.at : ""
  const responses = Array.isArray(r.responses)
    ? r.responses.filter(
        (e): e is Response =>
          typeof e === "object" && e !== null && typeof (e as Response).id === "string",
      )
    : []
  return {
    ...(r as unknown as Batch),
    at,
    holdUntil: typeof r.holdUntil === "string" ? r.holdUntil : at,
    items: typeof r.items === "number" ? r.items : responses.length,
    prompt: typeof r.prompt === "string" ? r.prompt : "",
    wake: (r.wake as Batch["wake"]) ?? null,
    responses,
  }
}

// True when the file is missing, empty, or its last byte is a newline.
function endsWithNewline(path: string): boolean {
  if (!existsSync(path)) return true
  const fd = openSync(path, "r")
  try {
    const size = fstatSync(fd).size
    if (size === 0) return true
    const last = Buffer.alloc(1)
    readSync(fd, last, 0, 1, size - 1)
    return last[0] === 0x0a
  } finally {
    closeSync(fd)
  }
}
