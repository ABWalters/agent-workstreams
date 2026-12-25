// The files attached to one thread: what they are (files.json), the last copy the hub read
// (files/<hash>) and the copy the user last read (files/<hash>.read). The copies are what clients
// see, so a removed worktree or a finished thread still has readable files.
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import type {
  BlockRef,
  BlockView,
  FileDetail,
  FileEntry,
  FileFormat,
  FileKind,
  HubEvent,
} from "@threadwrangler/contract"
import { anchorLines } from "@threadwrangler/core"
import { codeTree, markdownTree, titleOf } from "@threadwrangler/pages/file"
import { commentsOf } from "@threadwrangler/pages/view"
import type { FilePort } from "@threadwrangler/rules"
import { HubError, MAX_FILES, notFound } from "@threadwrangler/rules"
import { type Store, writeAtomic } from "../store/store.ts"
import { type FileRead, readRepoFile } from "./file-read.ts"
import { isCheckout, type Repo, repoOf, splitCheckout } from "./worktree.ts"

export type FileRecord = Omit<FileEntry, "unread"> & {
  // The checkout it is read from and the repository that must still own it. Never sent to a
  // client.
  root: string
  repo: Repo
  hash: string
  attachedAt: string
  readHash: string | null
}

const hashOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex").slice(0, 16)
const idOf = (path: string) =>
  `file:${createHash("sha256").update(path).digest("hex").slice(0, 12)}`

export class Files implements FilePort {
  constructor(
    private readonly store: Store,
    private readonly now: () => Date,
  ) {}

  records(thread: string): FileRecord[] {
    const path = join(this.store.dir(thread), "files.json")
    if (!existsSync(path)) return []
    try {
      return JSON.parse(readFileSync(path, "utf8")) as FileRecord[]
    } catch (error) {
      console.error(`threadwrangler: ${thread}: unreadable files.json: ${(error as Error).message}`)
      return []
    }
  }

  private save(thread: string, records: FileRecord[]): void {
    const path = join(this.store.dir(thread), "files.json")
    writeAtomic(path, `${JSON.stringify(records, null, 2)}\n`)
  }

  private copy(thread: string, id: string, read = false): string {
    const dir = join(this.store.dir(thread), "files")
    mkdirSync(dir, { recursive: true })
    return join(dir, `${id.slice("file:".length)}${read ? ".read" : ""}`)
  }

  private record(thread: string, id: string): FileRecord {
    const found = this.records(thread).find((r) => r.id === id)
    if (!found) throw notFound(`file "${id}" in ${thread}`)
    return found
  }

  // `session` is the session's own checkout; `given` may name a file in any checkout of its
  // repository by an absolute path.
  attach(thread: string, session: string, given: string, kind?: FileKind): FileEntry {
    const { repo, root, path } = locate(session, given)
    const read = readRepoFile(root, path)
    if (!read.ok) throw new HubError(`Not attached: ${read.why}.`)
    const records = this.records(thread)
    const known = records.find((r) => r.path === path)
    if (!known && records.length >= MAX_FILES) {
      throw new HubError(`A thread takes at most ${MAX_FILES} files; remove one first.`)
    }
    const at = this.now().toISOString()
    const hash = hashOf(read.bytes)
    const record: FileRecord = {
      id: idOf(path),
      path,
      root,
      repo,
      fromMain: false,
      title: titleOf(read.text, path, read.format === "markdown"),
      kind: kind ?? known?.kind ?? "other",
      format: read.format,
      state: "ok",
      stateAt: null,
      hash,
      version: known ? known.version + (known.hash === hash ? 0 : 1) : 1,
      changedAt: known?.hash === hash ? known.changedAt : at,
      attachedAt: known?.attachedAt ?? at,
      readHash: known?.readHash ?? null,
    }
    writeAtomic(this.copy(thread, record.id), read.bytes)
    this.save(thread, known ? records.map((r) => (r === known ? record : r)) : [...records, record])
    return entryOf(record)
  }

  remove(thread: string, path: string): boolean {
    const records = this.records(thread)
    const found = records.find((r) => r.path === path)
    if (!found) return false
    this.save(
      thread,
      records.filter((r) => r !== found),
    )
    rmSync(this.copy(thread, found.id), { force: true })
    rmSync(this.copy(thread, found.id, true), { force: true })
    return true
  }

  // Reads every file again. A file that cannot be read keeps its last copy and says why.
  refresh(thread: string): void {
    const records = this.records(thread)
    let dirty = false
    for (const record of records) {
      const { read, fromMain } = readRecord(record)
      if (fromMain !== record.fromMain) {
        record.fromMain = fromMain
        dirty = true
      }
      const state = read.ok ? "ok" : read.state
      const hash = read.ok ? hashOf(read.bytes) : record.hash
      if (state === record.state && hash === record.hash) continue
      dirty = true
      const at = this.now().toISOString()
      if (state !== record.state) Object.assign(record, { state, stateAt: read.ok ? null : at })
      if (!read.ok || hash === record.hash) continue
      writeAtomic(this.copy(thread, record.id), read.bytes)
      Object.assign(record, {
        hash,
        changedAt: at,
        version: record.version + 1,
        title: titleOf(read.text, record.path, record.format === "markdown"),
      })
    }
    if (dirty) this.save(thread, records)
  }

  list(thread: string): FileEntry[] {
    return this.records(thread).map(entryOf)
  }

  // The files as blocks, for what treats a comment on one like a comment on a block.
  refs(thread: string): BlockRef[] {
    return this.records(thread).map(refOf)
  }

  private text(thread: string, id: string, read = false): string {
    const path = this.copy(thread, id, read)
    return existsSync(path) ? readFileSync(path, "utf8") : ""
  }

  private view(record: FileRecord, source: string, events: HubEvent[]): BlockView {
    const markdown = record.format === "markdown"
    const tree = markdown ? markdownTree(source, record.id) : codeTree(source, record.path)
    const ref = refOf(record)
    // A comment goes out of date when its words go, not on any edit of the file.
    const flat = squash(source)
    const comments = commentsOf(ref, events).map((t) =>
      t.status !== "resolved" && t.quote && !flat.includes(squash(t.quote))
        ? { ...t, status: "outdated" as const }
        : t,
    )
    return {
      id: record.id,
      kind: "File",
      tree,
      interactive: null,
      answered: false,
      chosen: [],
      changed: null,
      version: record.version,
      createdAt: ref.createdAt,
      updatedAt: ref.updatedAt,
      comments,
    }
  }

  detail(thread: string, id: string, events: HubEvent[]): FileDetail {
    const record = this.record(thread, id)
    const file = entryOf(record)
    if (record.format === "image" || record.format === "pdf") return { file }
    const block = this.view(record, this.text(thread, id), events)
    const changed = record.readHash !== null && record.readHash !== record.hash
    if (!changed) return { file, block }
    return { file, block, before: this.view(record, this.text(thread, id, true), []) }
  }

  // The stored copy of a file and its name's ending, to serve a picture or a PDF.
  raw(thread: string, id: string): { path: string; format: FileFormat; name: string } {
    const record = this.record(thread, id)
    const name = record.path.split("/").at(-1) as string
    return { path: this.copy(thread, id), format: record.format, name }
  }

  markRead(thread: string, id: string, version: number): void {
    const records = this.records(thread)
    const record = records.find((r) => r.id === id)
    // A read of an older version says nothing about the one now.
    if (!record || record.version !== version || record.readHash === record.hash) return
    record.readHash = record.hash
    writeAtomic(this.copy(thread, id, true), readFileSync(this.copy(thread, id)))
    this.save(thread, records)
  }

  // Where a comment on a file is: its path and lines, or why it takes none.
  commentTarget(thread: string, id: string, anchor?: string): { file: string; lines?: string } {
    const record = this.record(thread, id)
    if (record.format !== "markdown" || record.state === "deleted") {
      throw new Error(`"${record.path}" is read only`)
    }
    const tree = markdownTree(this.text(thread, id), id)
    const lines = anchorLines(tree, anchor)
    return { file: record.path, ...(lines ? { lines } : {}) }
  }
}

// Where a named file is: the session's checkout for a relative path, else the worktree of the
// same repository that holds it.
function locate(session: string, given: string): { repo: Repo; root: string; path: string } {
  const repo = repoOf(session)
  if (!repo) throw new HubError("Not attached: the session's repository cannot be read.")
  if (!given.startsWith("/")) return { repo, root: session, path: given.replace(/^\.\//, "") }
  const found = splitCheckout(given)
  if (!found || (found.root !== session && !isCheckout(found.root, repo))) {
    throw new HubError("Not attached: the path is not in a worktree of the session's repository.")
  }
  return { repo, ...found }
}

// The file from its worktree. Once that worktree is removed, the same path in the main checkout.
function readRecord(record: FileRecord): { read: FileRead; fromMain: boolean } {
  const { root, repo, path } = record
  if (isCheckout(root, repo)) return { read: readRepoFile(root, path), fromMain: false }
  const main = repo.main && isCheckout(repo.main, repo) ? repo.main : null
  const read = main ? readRepoFile(main, path) : null
  if (read && (read.ok || read.state !== "deleted")) return { read, fromMain: true }
  return {
    read: { ok: false, state: "deleted", why: "its worktree was removed" },
    fromMain: false,
  }
}

// The path a file is listed under, for a name given to remove it.
export function listedPath(given: string): string {
  return given.startsWith("/") ? (splitCheckout(given)?.path ?? given) : given.replace(/^\.\//, "")
}

const squash = (text: string) => text.replace(/[\s*_`#>|[\]-]+/g, "").toLowerCase()

function refOf(record: FileRecord): BlockRef {
  return {
    id: record.id,
    kind: "File",
    since: record.attachedAt,
    createdAt: record.attachedAt,
    updatedAt: record.changedAt,
    version: record.version,
  }
}

function entryOf(record: FileRecord): FileEntry {
  const { root: _root, repo: _repo, hash, attachedAt: _at, readHash, ...entry } = record
  const unread = readHash === null ? "new" : readHash === hash ? null : "updated"
  return { ...entry, unread }
}
