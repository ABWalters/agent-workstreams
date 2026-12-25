// What the hub accepts as an asset, whatever keeps the bytes: a picture, an <Html> page or a diff.
// The bytes must match the type the name gives (a PNG is a PNG, not a text file renamed). An SVG is
// stored in its canonical form (mdx/svg.ts), never as sent.
import { createHash } from "node:crypto"
import { extname } from "node:path"
import { canonicalSvg } from "@threadwrangler/pages/svg"
import { HubError } from "../errors.ts"

export const IMAGE_TYPES = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"])
export const MAX_BYTES = 5 * 1024 * 1024
// Inline or file HTML is capped at 1 MB: a live component preview, not a site.
export const MAX_HTML_BYTES = 1024 * 1024
// A name an asset can have.
export const ASSET_NAME = /^[a-f0-9]{12}\.(png|jpe?g|gif|webp|svg|html|diff)$/

// Keeps checked bytes and answers with their asset name.
export type Save = (bytes: Buffer, ext: string, name: string) => string

// A picture uploaded through put_asset: base64 bytes and the file name, which gives the type. The
// name is never used as a path, so only its extension matters.
export function storeUpload(save: Save, name: string, base64: string): string {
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
  return storeImage(save, name, bytes, ext)
}

// The body of an inline <Html> block, stored as an HTML asset.
export function storeHtml(save: Save, body: string): string {
  const bytes = Buffer.from(body, "utf8")
  if (bytes.length > MAX_HTML_BYTES) throw new HubError("Html is over 1 MB")
  return save(bytes, ".html", assetName(bytes, ".html"))
}

// Checks the bytes against an image type and stores them. An SVG is stored canonical.
export function storeImage(save: Save, label: string, bytes: Buffer, ext: string): string {
  if (ext === ".svg") {
    if (!matchesType(ext, bytes)) throw new HubError(`"${label}" is not a real SVG file`)
    const canonical = canonicalSvg(bytes.toString("utf8"))
    if ("problem" in canonical) throw new HubError(`image "${label}": ${canonical.problem}`)
    const svg = Buffer.from(canonical.svg, "utf8")
    return save(svg, ext, assetName(svg, ext))
  }
  return checkedStore(save, label, bytes, ext)
}

// Keeps an asset another hub stored: the bytes must be what its name says.
export function storeNamed(save: Save, name: string, base64: string): void {
  if (!ASSET_NAME.test(name)) throw new HubError(`"${name}" is not an asset name`)
  const bytes = Buffer.from(base64, "base64")
  if (bytes.length > MAX_BYTES) throw new HubError(`"${name}" is over 5 MB`)
  const ext = extname(name)
  const same: Save = (kept, keptExt, keptName) => {
    if (keptName !== name) throw new HubError(`"${name}" does not match its content`)
    return save(kept, keptExt, keptName)
  }
  if (IMAGE_TYPES.has(ext)) storeImage(same, name, bytes, ext)
  else checkedStore(same, name, bytes, ext)
}

export function checkedStore(save: Save, label: string, bytes: Buffer, ext: string): string {
  if (!matchesType(ext, bytes)) {
    throw new HubError(`"${label}" is not a real ${ext.slice(1).toUpperCase()} file`)
  }
  return save(bytes, ext, assetName(bytes, ext))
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
export function isText(bytes: Buffer): boolean {
  if (bytes.includes(0)) return false
  return Buffer.from(bytes.toString("utf8"), "utf8").equals(bytes)
}

// An asset is named by its content, so the same bytes are stored once.
export const assetName = (bytes: Buffer, ext: string) =>
  `${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}${ext}`
