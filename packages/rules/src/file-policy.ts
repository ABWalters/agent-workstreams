// What may be attached to a thread, for both hubs: which paths, which types, how big, and
// which content looks like a secret. The hubs have no say in loosening it.
import type { FileFormat } from "@threadwrangler/contract"

export const FILE_LIMIT = 1024 * 1024
export const MAX_FILES = 30

const MARKDOWN = ["md", "markdown", "mdx"]
const IMAGE = ["png", "jpg", "jpeg", "gif", "webp"]
// Text the reader shows with line numbers. HTML and SVG are shown as source and never run.
const TEXT = [
  "txt",
  "csv",
  "tsv",
  "json",
  "yaml",
  "yml",
  "toml",
  "xml",
  "html",
  "htm",
  "svg",
  "css",
  "scss",
  "diff",
  "patch",
  "sql",
  "sh",
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "rs",
  "go",
  "java",
  "kt",
  "swift",
  "c",
  "h",
  "cpp",
  "hpp",
  "rb",
  "php",
  "lua",
]

export function formatOf(path: string): FileFormat | null {
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase()
  if (!ext) return null
  if (MARKDOWN.includes(ext)) return "markdown"
  if (IMAGE.includes(ext)) return "image"
  if (ext === "pdf") return "pdf"
  return TEXT.includes(ext) ? "text" : null
}

// Names that hold secrets by convention, on any part of the path.
const SECRET_NAME =
  /secret|credential|passwd|password|private[-_.]?key|api[-_]?key|id_(rsa|dsa|ecdsa|ed25519)|service[-_.]?account|htpasswd|kubeconfig|tfstate|(^|[-_.])(auth|tokens?|env)\.(json|ya?ml|toml|txt)$/i

// Why a repo-relative path cannot be attached, or null when it can.
export function pathProblem(path: string): string | null {
  if (!path || path.length > 300) return "give a path of at most 300 characters"
  const odd = [...path].some((c) => c === "\\" || c < " " || c === "\x7f")
  if (odd) return "the path has characters a file name should not"
  if (path.startsWith("/") || /^[A-Za-z]:/.test(path)) {
    return "give the path relative to the repo root, not an absolute one"
  }
  const parts = path.split("/")
  if (parts.some((p) => p === "" || p === "." || p === "..")) {
    return "the path must not have empty, . or .. parts"
  }
  if (parts.some((p) => p.startsWith("."))) return "dotfiles and dot folders are not attached"
  if (parts.includes("node_modules")) return "files under node_modules are not attached"
  if (parts.some((p) => SECRET_NAME.test(p))) return "the name says it may hold a secret"
  if (!formatOf(path)) {
    return "only Markdown, text, code, pictures (png, jpg, gif, webp) and PDF can be attached"
  }
  return null
}

const SECRET_TEXT = [
  /-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{50,}\b/,
  /\bsk-(ant-|proj-)?[A-Za-z0-9_-]{32,}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{20,}\b/,
  /\bAIza[A-Za-z0-9_-]{35}\b/,
]

const starts = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0))

const PICTURE_OR_PDF = (b: Uint8Array) =>
  starts(b, 0, "\x89PNG") ||
  starts(b, 0, "\xff\xd8\xff") ||
  starts(b, 0, "GIF8") ||
  (starts(b, 0, "RIFF") && starts(b, 8, "WEBP")) ||
  starts(b, 0, "%PDF-")

// Why these bytes cannot be kept under this format, or null when they can. `text` is the decoded
// content for Markdown and text.
export function contentProblem(format: FileFormat, bytes: Uint8Array, text: string): string | null {
  if (bytes.length > FILE_LIMIT) return "the file is over 1 MB"
  if (format === "image" || format === "pdf") {
    return PICTURE_OR_PDF(bytes) ? null : "the file is not the picture or PDF its name says"
  }
  if (bytes.includes(0)) return "the file is binary, not text"
  if (SECRET_TEXT.some((pattern) => pattern.test(text))) {
    return "the content looks like it holds a secret (a private key or an access token)"
  }
  return null
}
