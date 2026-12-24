// One-off: moves a status-hub data folder to Threadwrangler's names and record shapes. Delete it once
// the move is done. The old folder is never changed; a .tar.gz of it is written beside it first.
//
//   bun scripts/move-data.ts <old> <new> [hub origin …]
//
// Stop the hub before running it. Links to /w/<id> are rewritten when they are relative or start
// with one of the given origins.
import { execFileSync } from "node:child_process"
import {
  chmodSync,
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { join, resolve } from "node:path"

type Json = Record<string, unknown>

// Editing the text of these would change what the user's answer was given to, so their links stay.
const ANSWERABLE = new Set(["Ask", "Asks", "ActionRequired", "Message"])

const rename = (record: Json, from: string, to: string) => {
  if (!(from in record)) return
  record[to] = record[from]
  delete record[from]
}

// A stored response or event. `thread` used to name a comment thread, so it moves first.
function record(value: Json): Json {
  if (value.type === "response") rename(value, "thread", "replyTo")
  if (value.type === "resolve" || value.type === "thread-reply") rename(value, "thread", "comment")
  if (value.type === "thread-reply") value.type = "comment-reply"
  rename(value, "workstream", "thread")
  return value
}

export function linkRewriter(origins: string[]): (text: string) => string {
  const hosts = origins.map((o) => o.replace(/\/+$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  const before = [String.raw`\]\(`, String.raw`href="`, ...hosts].join("|")
  const link = new RegExp(`(${before})/w/(?=[a-z0-9-])`, "g")
  return (text) => text.replace(link, "$1/thread/")
}

// Applies `fix` to every string in a JSON value.
const strings = (value: unknown, fix: (s: string) => string): unknown => {
  if (typeof value === "string") return fix(value)
  if (Array.isArray(value)) return value.map((v) => strings(v, fix))
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, strings(v, fix)]))
}

const write = (path: string, text: string) => {
  const { mode } = statSync(path)
  writeFileSync(path, text)
  chmodSync(path, mode)
}

// A file that does not parse was already skipped by the hub; it is copied as it is.
function editJson(path: string, edit: (value: Json) => unknown, broken: string[]): void {
  if (!existsSync(path)) return
  const text = readFileSync(path, "utf8")
  let value: Json
  try {
    value = JSON.parse(text) as Json
  } catch {
    broken.push(path)
    return
  }
  const indent = text.includes('\n  "') ? 2 : undefined
  write(path, `${JSON.stringify(edit(value), null, indent)}\n`)
}

const names = (dir: string, end: string) =>
  existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith(end)) : []

function moveThread(dir: string, fix: (s: string) => string, broken: string[]): void {
  const kinds = new Map<string, string>()
  editJson(
    join(dir, "page.json"),
    (page) => {
      for (const b of (page.blocks ?? []) as { id: string; kind: string }[]) kinds.set(b.id, b.kind)
      if (typeof page.summary === "string") page.summary = fix(page.summary)
      return page
    },
    broken,
  )
  for (const name of names(join(dir, "blocks"), ".mdx")) {
    if (ANSWERABLE.has(kinds.get(name.slice(0, -4)) ?? "")) continue
    const path = join(dir, "blocks", name)
    write(path, fix(readFileSync(path, "utf8")))
  }
  const events = join(dir, "events.jsonl")
  if (existsSync(events)) {
    const lines = readFileSync(events, "utf8").split("\n")
    const moved = lines.map((line) => {
      if (!line) return line
      try {
        const event = record(JSON.parse(line) as Json)
        if (event.type === "notification") event.text = fix(String(event.text))
        return JSON.stringify(event)
      } catch {
        broken.push(events)
        return line
      }
    })
    write(events, moved.join("\n"))
  }
  for (const name of names(join(dir, "batches"), ".json")) {
    editJson(
      join(dir, "batches", name),
      (batch) => {
        rename(batch, "workstream", "thread")
        for (const r of (batch.responses ?? []) as Json[]) record(r)
        return batch
      },
      broken,
    )
  }
  for (const name of names(join(dir, "archive"), ".json")) {
    editJson(join(dir, "archive", name), (archive) => strings(archive, fix), broken)
  }
  // The text last read must change with the blocks, or they would show as changed.
  editJson(join(dir, "reads.json"), (reads) => strings(reads, fix), broken)
}

export function moveData(from: string, to: string, origins: string[] = []) {
  const source = resolve(from)
  const target = resolve(to)
  if (!existsSync(source)) throw new Error(`${source} does not exist`)
  if (existsSync(target)) throw new Error(`${target} already exists; nothing was changed`)
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const backup = `${source}.backup-${stamp}.tar.gz`
  // It holds the voice key and push tokens, so only the owner may read it.
  writeFileSync(backup, "", { mode: 0o600 })
  execFileSync("tar", ["-czf", backup, "-C", source, "."])

  const work = `${target}.moving`
  rmSync(work, { recursive: true, force: true })
  cpSync(source, work, { recursive: true, preserveTimestamps: true })
  const fix = linkRewriter(origins)
  const broken: string[] = []
  let threads = 0
  for (const entry of readdirSync(work, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue
    moveThread(join(work, entry.name), fix, broken)
    threads++
  }
  for (const name of names(join(work, "_requests"), ".json")) {
    editJson(join(work, "_requests", name), (r) => (rename(r, "workstream", "thread"), r), broken)
  }
  renameSync(work, target)
  const unread = [...new Set(broken)].map((p) => p.replace(work, target))
  return { backup, threads, unread }
}

if (import.meta.main) {
  const [from, to, ...origins] = process.argv.slice(2)
  if (!from || !to) {
    console.error("usage: bun scripts/move-data.ts <old> <new> [hub origin …]")
    process.exit(2)
  }
  const done = moveData(from, to, origins)
  console.log(`moved ${done.threads} threads to ${to}; backup at ${done.backup}`)
  for (const path of done.unread) console.log(`copied unchanged, does not parse: ${path}`)
}
