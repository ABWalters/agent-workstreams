// Which checkouts belong to a session's repository. Read from git's own files, never by running
// git in the folder asked about: a worktree counts only when the repository's common dir has it
// registered and the registration points back at it.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, join, relative, resolve, sep } from "node:path"

export type Repo = {
  // The common git dir every checkout of the repository shares, and which folder on disk that
  // is: a path alone can be taken over by another repository.
  common: string
  id: string
  // The main checkout, when there is one.
  main: string | null
}

const real = (path: string): string | null => {
  try {
    return realpathSync(path)
  } catch {
    return null
  }
}

const line = (path: string): string | null => {
  try {
    return statSync(path).isFile() ? readFileSync(path, "utf8").trim() : null
  } catch {
    return null
  }
}

const identity = (path: string): string | null => {
  try {
    const { dev, ino } = statSync(path)
    return `${dev}:${ino}`
  } catch {
    return null
  }
}

// The git dir a checkout's `.git` names: the folder itself, or what the `.git` file points at.
function gitDirOf(root: string): string | null {
  const dot = join(root, ".git")
  const pointer = /^gitdir: (.+)$/.exec(line(dot) ?? "")?.[1]
  return pointer ? real(resolve(root, pointer)) : existsSync(join(dot, "HEAD")) ? real(dot) : null
}

export function repoOf(root: string): Repo | null {
  const gitDir = gitDirOf(root)
  if (!gitDir) return null
  const shared = line(join(gitDir, "commondir"))
  const common = shared ? real(resolve(gitDir, shared)) : gitDir
  const id = common && identity(common)
  if (!common || !id) return null
  // A submodule or a separate git dir has its main checkout where the session is.
  if (!shared) return { common, id, main: root }
  const main = basename(common) === ".git" ? dirname(common) : null
  return { common, id, main: main && gitDirOf(main) === common ? main : null }
}

// Whether `root` is a checkout of the repository: its main one, or a registered worktree.
export function isCheckout(root: string, repo: Repo, home = homedir()): boolean {
  if (real(root) !== root || root === dirname(root) || root === real(home)) return false
  if (identity(repo.common) !== repo.id) return false
  const gitDir = gitDirOf(root)
  // The main checkout must still be this repository's, not whatever took its path since.
  if (root === repo.main) return gitDir === repo.common
  if (!gitDir || dirname(gitDir) !== join(repo.common, "worktrees")) return false
  const back = line(join(gitDir, "gitdir"))
  return !!back && real(resolve(gitDir, back)) === real(join(root, ".git"))
}

// An absolute path as a checkout and the path inside it, by the nearest folder with a `.git`.
export function splitCheckout(path: string): { root: string; path: string } | null {
  // `..` after a link would not mean what it reads as.
  if (path.split("/").includes("..")) return null
  let at = dirname(resolve(path))
  while (!existsSync(join(at, ".git"))) {
    if (at === dirname(at)) return null
    at = dirname(at)
  }
  const root = real(at)
  return root ? { root, path: relative(at, resolve(path)).split(sep).join("/") } : null
}
