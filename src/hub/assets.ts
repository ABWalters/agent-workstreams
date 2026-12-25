// The local hub's assets: files in the thread's assets folder. file= may copy a picture, HTML
// page or diff from disk: the real path (symlinks resolved) must sit under the home or temp folder.
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { extname, join, sep } from "node:path"
import { diffModel, SourceError } from "@threadwrangler/pages/code-model"
import {
  assetName,
  checkedStore,
  HubError,
  IMAGE_TYPES,
  isText,
  MAX_BYTES,
  MAX_HTML_BYTES,
  type Save,
  storeImage,
} from "@threadwrangler/rules"
import { writeAtomic } from "../store/atomic.ts"

const TYPES = new Set([...IMAGE_TYPES, ".html", ".diff", ".patch"])
// A diff file is capped at 1 MB too: a pull request, not a repository.
const MAX_DIFF_BYTES = 1024 * 1024

export const saveTo =
  (dir: string): Save =>
  (bytes, _ext, name) => {
    mkdirSync(dir, { recursive: true })
    writeAtomic(join(dir, name), bytes)
    return name
  }

export function importAsset(dir: string, file: string): string {
  const ext = extname(file).toLowerCase()
  if (!TYPES.has(ext))
    throw new HubError(`"${file}" must be png, jpg, gif, webp, svg, html, diff or patch`)
  if (!existsSync(file)) throw new HubError(`"${file}" does not exist`)
  const real = realpathSync(file)
  if (!statSync(real).isFile()) throw new HubError(`"${file}" is not a file`)
  // A link named x.html may not publish some other file: the file it resolves to must carry the
  // same extension too. Its bytes are then checked against that type below.
  if (extname(real).toLowerCase() !== ext) {
    throw new HubError(`"${file}" points at a file that is not ${ext}; name the real file instead`)
  }
  if (!underAllowedRoot(real)) {
    throw new HubError(
      `"${file}" is outside your home and temp folders, so the server will not read it`,
    )
  }
  const isDiff = ext === ".diff" || ext === ".patch"
  const limit = ext === ".html" ? MAX_HTML_BYTES : isDiff ? MAX_DIFF_BYTES : MAX_BYTES
  if (statSync(real).size > limit) throw new HubError(`"${file}" is over ${limit / 1024 / 1024} MB`)
  const bytes = readFileSync(real)
  if (isDiff) return storeDiff(dir, file, bytes)
  if (ext === ".html") return checkedStore(saveTo(dir), file, bytes, ext)
  return storeImage(saveTo(dir), file, bytes, ext)
}

// A diff file must be UTF-8 text that parses as a unified diff; it is served as text, not markup.
function storeDiff(dir: string, file: string, bytes: Buffer): string {
  if (!isText(bytes)) throw new HubError(`"${file}" is not a UTF-8 text diff`)
  try {
    diffModel(bytes.toString("utf8"))
  } catch (error) {
    if (error instanceof SourceError) {
      throw new HubError(`diff "${file}" line ${error.line}: ${error.message}`)
    }
    throw error
  }
  return saveTo(dir)(bytes, ".diff", assetName(bytes, ".diff"))
}

// The folders `file=` may read from. Resolved once, so a symlinked home still matches.
function allowedRoots(): string[] {
  return [homedir(), tmpdir()].map((dir) => {
    try {
      return realpathSync(dir)
    } catch {
      return dir
    }
  })
}

function underAllowedRoot(real: string): boolean {
  return allowedRoots().some(
    (root) => real === root || real.startsWith(root.endsWith(sep) ? root : root + sep),
  )
}
