// Reads one attached file from a session's repo. The hub has no sign-in, so everything here says
// no unless it is sure: the path rules apply to the name given and again to where it really leads,
// and only a plain, unlinked, not-ignored file inside the repo is opened.
import { execFileSync } from "node:child_process"
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  openSync,
  readSync,
  realpathSync,
  statSync,
} from "node:fs"
import { homedir } from "node:os"
import { dirname, join, relative, sep } from "node:path"
import type { FileFormat } from "@threadwrangler/contract"
import { contentProblem, FILE_LIMIT, formatOf, pathProblem } from "@threadwrangler/rules"

export type FileRead =
  | { ok: true; bytes: Buffer; text: string; format: FileFormat }
  | { ok: false; state: "deleted" | "too-large" | "refused"; why: string }

const real = (path: string): string | null => {
  try {
    return realpathSync(path)
  } catch {
    return null
  }
}

// The repo a session works in: the nearest folder above it with a .git. A home folder or the whole
// disk as a "repo" would open far too much, so neither counts.
export function repoRoot(directory: string, home = homedir()): string | null {
  let at = directory ? real(directory) : null
  while (at) {
    if (existsSync(join(at, ".git"))) {
      return at === dirname(at) || at === real(home) ? null : at
    }
    if (at === dirname(at)) return null
    at = dirname(at)
  }
  return null
}

// Whether git ignores the path. Anything but a clear answer counts as ignored.
function ignored(root: string, path: string): boolean {
  try {
    execFileSync("git", ["-C", root, "-c", "core.fsmonitor=false", "check-ignore", "-q", path], {
      stdio: "ignore",
      timeout: 5000,
    })
    return true
  } catch (error) {
    return (error as { status?: number }).status !== 1
  }
}

const refused = (why: string): FileRead => ({ ok: false, state: "refused", why })
const gone: FileRead = { ok: false, state: "deleted", why: "there is no such file in the repo" }

export function readRepoFile(root: string, path: string): FileRead {
  const named = pathProblem(path)
  if (named) return refused(named)
  if (real(root) !== root) return gone
  const target = real(join(root, path))
  if (!target) return gone
  if (!target.startsWith(root + sep)) return refused("the path leads outside the repo")
  const inside = relative(root, target).split(sep).join("/")
  const led = pathProblem(inside)
  if (led) return refused(`the path leads to ${inside}: ${led}`)
  // A repository inside the checkout is someone else's.
  for (let at = dirname(target); at !== root; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return refused("the path is inside another repository")
  }
  const format = formatOf(path) as FileFormat
  if (formatOf(inside) !== format) return refused(`the path leads to another type of file`)
  if (ignored(root, inside)) return refused("git ignores this file, so it is not attached")
  let fd: number
  try {
    // Non-blocking, so a pipe cannot hang the hub; no-follow, so a last-moment link is refused.
    fd = openSync(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  } catch {
    return gone
  }
  try {
    const opened = fstatSync(fd)
    if (!opened.isFile()) return refused("only a plain file can be attached")
    if (opened.nlink > 1) return refused("a file with a second hard link is not attached")
    // A folder on the way may have been swapped for a link since the check above.
    if (real(target) !== target || statSync(target).ino !== opened.ino) {
      return refused("the file moved while it was read")
    }
    if (opened.size > FILE_LIMIT) {
      return { ok: false, state: "too-large", why: "the file is over 1 MB" }
    }
    const buffer = Buffer.alloc(FILE_LIMIT + 1)
    let length = 0
    for (let n = 1; n > 0 && length < buffer.length; length += n) {
      n = readSync(fd, buffer, length, buffer.length - length, null)
    }
    if (length > FILE_LIMIT) {
      return { ok: false, state: "too-large", why: "the file is over 1 MB" }
    }
    const bytes = Buffer.from(buffer.subarray(0, length))
    const text = format === "image" || format === "pdf" ? "" : bytes.toString("utf8")
    const bad = contentProblem(format, bytes, text)
    return bad ? refused(bad) : { ok: true, bytes, text, format }
  } finally {
    closeSync(fd)
  }
}
