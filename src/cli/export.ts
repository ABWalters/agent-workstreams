// `threadwrangler export [--out <file>]`: the unfinished threads of the local hub as a file for a
// hosted hub's /import page. Without --out it only counts. The data is only read.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import {
  storeNamed,
  type ThreadRecord,
  TRANSFER_FORMAT,
  type TransferFile,
  unheard,
} from "@threadwrangler/rules"
import { loadConfig } from "../server/create.ts"
import { ReadOnlyStore } from "../store/read-only.ts"

export type ExportCounts = {
  threads: number
  finishedOrArchived: number
  unreadable: number
  snoozed: number
  blocks: number
  openSends: number
  pictures: number
  pictureBytes: number
  // Left behind.
  owned: number
  attachedFiles: number
  refusedPictures: number
  missingBlocks: number
  requests: number
}

const jsonFiles = (dir: string) =>
  existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".json")) : []

// Start requests that never became a thread.
function openRequests(root: string): number {
  const dir = join(root, "_requests")
  return jsonFiles(dir).filter((name) => {
    try {
      const { state, thread } = JSON.parse(readFileSync(join(dir, name), "utf8"))
      return !thread && state !== "undone"
    } catch {
      return true
    }
  }).length
}

function attachedFiles(path: string): number {
  if (!existsSync(path)) return 0
  try {
    return (JSON.parse(readFileSync(path, "utf8")) as unknown[]).length
  } catch {
    return 1
  }
}

function assetsOf(store: ReadOnlyStore, id: string, counts: ExportCounts) {
  const dir = store.assetDir(id)
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    try {
      const bytes = readFileSync(join(dir, name))
      const base64 = bytes.toString("base64")
      storeNamed((_bytes, _ext, kept) => kept, name, base64)
      counts.pictures++
      counts.pictureBytes += bytes.length
      return [{ name, base64 }]
    } catch {
      counts.refusedPictures++
      return []
    }
  })
}

export function exportThreads(env: NodeJS.ProcessEnv = process.env) {
  const { root } = loadConfig(env)
  if (!existsSync(root)) throw new Error(`no data at ${root}`)
  const store = new ReadOnlyStore(root)
  const counts: ExportCounts = {
    threads: 0,
    finishedOrArchived: 0,
    unreadable: 0,
    snoozed: 0,
    blocks: 0,
    openSends: 0,
    pictures: 0,
    pictureBytes: 0,
    owned: 0,
    attachedFiles: 0,
    refusedPictures: 0,
    missingBlocks: 0,
    requests: openRequests(root),
  }
  const ids = store.listIds()
  counts.unreadable = readdirSync(root).filter((id) => store.has(id)).length - ids.length
  const file: TransferFile = { format: TRANSFER_FORMAT, version: 1, threads: [] }
  for (const id of ids.sort()) {
    const page = store.readPage(id)
    if (page.state === "finished" || page.archived) {
      counts.finishedOrArchived++
      continue
    }
    const sources: ThreadRecord["sources"] = {}
    const blocks = page.blocks.filter((block) => {
      const mdx = store.readBlock(id, block.id)
      if (mdx === undefined) counts.missingBlocks++
      else sources[block.id] = mdx
      return mdx !== undefined
    })
    const record: ThreadRecord = {
      page: { ...page, blocks },
      sources,
      archives: store.readArchives(id),
      events: store.readEvents(id),
      batches: store.readBatches(id),
      reads: store.loadReads(store.dir(id)),
    }
    counts.threads++
    counts.blocks += blocks.length
    if (page.snoozed) counts.snoozed++
    if (page.owner || page.holder) counts.owned++
    counts.openSends += record.batches.filter(unheard).length
    counts.attachedFiles += attachedFiles(join(store.dir(id), "files.json"))
    file.threads.push({ record, assets: assetsOf(store, id, counts) })
  }
  return { root, file, counts }
}

function report(c: ExportCounts): string {
  const mb = (c.pictureBytes / 1024 / 1024).toFixed(1)
  return [
    `${c.threads} unfinished threads (${c.snoozed} snoozed): ${c.blocks} blocks, ${c.pictures} pictures (${mb} MB), ${c.openSends} sends no agent has read, which will wait for one.`,
    `Left out: ${c.finishedOrArchived} finished or archived, ${c.unreadable} unreadable.`,
    "",
    "Does not carry over:",
    `  session ownership of ${c.owned} threads`,
    `  ${c.attachedFiles} attached files`,
    `  ${c.refusedPictures} pictures the hub would refuse`,
    `  ${c.missingBlocks} blocks with no source`,
    `  ${c.requests} start requests with no thread yet`,
    "  settings, notification devices, the voice key and the tool-call log",
  ].join("\n")
}

// Runs the command and returns what to print.
export function exportCommand(args: string[], env: NodeJS.ProcessEnv = process.env): string {
  const [flag, out] = args
  if (args.length > 0 && (flag !== "--out" || !out || args.length > 2)) {
    throw new Error("usage: threadwrangler export [--out <file>]")
  }
  const { root, file, counts } = exportThreads(env)
  if (!out) return `${report(counts)}\n\nDry run. Write the file with --out <file>.`
  const inside = relative(resolve(root), resolve(out))
  if (!inside.startsWith("..")) throw new Error("write the file outside the data folder")
  // Never replaces a file; readable by you alone.
  writeFileSync(out, JSON.stringify(file), { flag: "wx", mode: 0o600 })
  return `${report(counts)}\n\nWrote ${out}. It holds your threads: delete it after the import.`
}
