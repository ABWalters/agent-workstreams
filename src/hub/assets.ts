// Copies a picture the agent names (by path, or uploaded with put_asset) or an HTML page for <Html>
// into the workstream's assets folder. Files are named by their content hash, so the same file is
// stored once and a block can't point outside the folder.
//
// What is accepted: for file=, the real path (symlinks resolved) must sit under the home folder or
// the temp folder. For both routes the bytes must match the type the name gives (a PNG is a PNG,
// not a text file renamed). An SVG is stored in its canonical form (mdx/svg.ts), never as sent.
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { extname, join, sep } from "node:path"
import { diffModel, SourceError } from "@status-hub/pages/code-model"
import { canonicalSvg } from "@status-hub/pages/svg"
import { HubError } from "@status-hub/rules"
import { writeAtomic } from "../store/store.ts"

const IMAGE_TYPES = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"])
const TYPES = new Set([...IMAGE_TYPES, ".html", ".diff", ".patch"])
const MAX_BYTES = 5 * 1024 * 1024
// Inline or file HTML is capped at 1 MB: a live component preview, not a site.
export const MAX_HTML_BYTES = 1024 * 1024
// A diff file is capped at 1 MB too: a pull request, not a repository.
const MAX_DIFF_BYTES = 1024 * 1024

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
      `"${file}" is outside your home and temp folders, so the hub will not read it`,
    )
  }
  const isDiff = ext === ".diff" || ext === ".patch"
  const limit = ext === ".html" ? MAX_HTML_BYTES : isDiff ? MAX_DIFF_BYTES : MAX_BYTES
  if (statSync(real).size > limit) throw new HubError(`"${file}" is over ${limit / 1024 / 1024} MB`)
  const bytes = readFileSync(real)
  if (isDiff) return storeDiff(dir, file, bytes)
  if (ext === ".html") return checkedStore(dir, file, bytes, ext)
  return storeImage(dir, file, bytes, ext)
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
  return store(dir, bytes, ".diff")
}

// A picture uploaded through put_asset: base64 bytes and the file name, which gives the type. The
// name is never used as a path, so only its extension matters.
export function storeUpload(dir: string, name: string, base64: string): string {
  const ext = extname(name).toLowerCase()
  if (!IMAGE_TYPES.has(ext)) throw new HubError(`"${name}" must end in png, jpg, gif, webp or svg`)
  if ([...name].some((c) => c === "/" || c === "\\" || c < " ") || name.length > 200) {
    throw new HubError("name must be a plain file name, such as shot.png")
  }
  const text = base64.replace(/\s+/g, "")
  if (text.length > Math.ceil(MAX_BYTES / 3) * 4) {
    throw new HubError(`"${name}" is over ${MAX_BYTES / 1024 / 1024} MB`)
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 !== 0) {
    throw new HubError(`"${name}": the content is not valid base64`)
  }
  const bytes = Buffer.from(text, "base64")
  if (bytes.length > MAX_BYTES)
    throw new HubError(`"${name}" is over ${MAX_BYTES / 1024 / 1024} MB`)
  return storeImage(dir, name, bytes, ext)
}

// The body of an inline <Html> block, stored as an HTML asset.
export function storeHtml(dir: string, body: string): string {
  const bytes = Buffer.from(body, "utf8")
  if (bytes.length > MAX_HTML_BYTES) throw new HubError("Html is over 1 MB")
  return store(dir, bytes, ".html")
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

// Checks the bytes against an image type and stores them. An SVG is stored canonical.
function storeImage(dir: string, label: string, bytes: Buffer, ext: string): string {
  if (ext === ".svg") {
    if (!matchesType(ext, bytes)) throw new HubError(`"${label}" is not a real SVG file`)
    const canonical = canonicalSvg(bytes.toString("utf8"))
    if ("problem" in canonical) throw new HubError(`image "${label}": ${canonical.problem}`)
    return store(dir, Buffer.from(canonical.svg, "utf8"), ext)
  }
  return checkedStore(dir, label, bytes, ext)
}

function checkedStore(dir: string, label: string, bytes: Buffer, ext: string): string {
  if (!matchesType(ext, bytes)) {
    throw new HubError(`"${label}" is not a real ${ext.slice(1).toUpperCase()} file`)
  }
  return store(dir, bytes, ext)
}

// Does the content look like the type its extension names? Raster types are checked by their
// signature; SVG and HTML are text, so they must be valid UTF-8 with the markup they name.
function matchesType(ext: string, bytes: Buffer): boolean {
  const head = bytes.subarray(0, 12)
  switch (ext) {
    case ".png":
      return head
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    case ".jpg":
    case ".jpeg":
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
    case ".gif":
      return (
        head.toString("latin1", 0, 6) === "GIF87a" || head.toString("latin1", 0, 6) === "GIF89a"
      )
    case ".webp":
      return head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP"
    case ".svg":
      return isText(bytes) && /<svg\b/i.test(bytes.toString("utf8"))
    case ".html":
      return isText(bytes) && /<[a-z!/]/i.test(bytes.toString("utf8"))
    case ".diff":
    case ".patch":
      return true
    default:
      return false
  }
}

// Valid UTF-8 with no NUL bytes: binary data, and most non-text files, fail here.
function isText(bytes: Buffer): boolean {
  if (bytes.includes(0)) return false
  return Buffer.from(bytes.toString("utf8"), "utf8").equals(bytes)
}

function store(dir: string, bytes: Buffer, ext: string): string {
  const name = `${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}${ext}`
  mkdirSync(dir, { recursive: true })
  writeAtomic(join(dir, name), bytes)
  return name
}
