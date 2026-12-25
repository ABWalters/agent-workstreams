// Where a page's text names an attached file. A paragraph or list that is nothing but paths shows as
// file rows; a path inside a sentence as a link. A path that is not attached stays plain text.
import type { FileEntry, TreeNode } from "@threadwrangler/contract"

export type Lookup = {
  files: FileEntry[]
  // The folder relative links are written from, inside a file; empty on the page.
  base: string
  // True inside a file: a relative link to anything not attached has nowhere to go.
  inFile?: boolean
}

// A relative link's path from the repo root, or null for an address that is not one.
export function repoPath(url: string, base = ""): string | null {
  if (/^([a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(url)) return null
  const out: string[] = []
  for (const part of `${base}${url.split(/[#?]/)[0]}`.split("/")) {
    if (part === "..") out.pop()
    else if (part && part !== ".") out.push(part)
  }
  try {
    return decodeURIComponent(out.join("/"))
  } catch {
    return out.join("/")
  }
}

const byPath = (look: Lookup, path: string | null) =>
  path ? look.files.find((f) => f.path === path) : undefined

// The file a link or a code span names.
export function fileOf(node: TreeNode, look: Lookup): FileEntry | undefined {
  if (node.type === "inlineCode") {
    return byPath(look, String(node.value ?? "").replace(/^\.\//, ""))
  }
  if (node.type !== "link") return undefined
  const url = String(node.url ?? "")
  return byPath(look, repoPath(url, look.base)) ?? byPath(look, repoPath(url))
}

export type Run = { text: string } | { file: FileEntry; text: string }

// Splits plain text at the attached paths in it. A path counts only when it stands alone.
export function textRuns(text: string, look: Lookup): Run[] {
  const runs: Run[] = []
  let rest = text
  while (rest) {
    let found: { at: number; file: FileEntry } | null = null
    for (const file of look.files) {
      let at = rest.indexOf(file.path)
      while (at >= 0) {
        const before = rest[at - 1] ?? " "
        const after = rest.slice(at + file.path.length)
        if (!/[\w/.-]/.test(before) && !/^([\w/-]|\.\w)/.test(after)) break
        at = rest.indexOf(file.path, at + 1)
      }
      if (at >= 0 && (!found || at < found.at)) found = { at, file }
    }
    if (!found) break
    if (found.at) runs.push({ text: rest.slice(0, found.at) })
    runs.push({ file: found.file, text: found.file.path })
    rest = rest.slice(found.at + found.file.path.length)
  }
  if (rest) runs.push({ text: rest })
  return runs
}

// A link inside a file that would only lead to a missing page of the hub.
export const deadLink = (node: TreeNode, look: Lookup) =>
  !!look.inFile && node.type === "link" && repoPath(String(node.url ?? "")) !== null

// The files a paragraph or list item is made of, or null when it says anything else.
function only(node: TreeNode, look: Lookup): FileEntry[] | null {
  const found: FileEntry[] = []
  for (const child of node.children ?? []) {
    if (child.type === "break") continue
    if (child.type === "text") {
      for (const run of textRuns(String(child.value ?? ""), look)) {
        if ("file" in run) found.push(run.file)
        else if (run.text.trim()) return null
      }
      continue
    }
    const file = fileOf(child, look)
    if (!file) return null
    found.push(file)
  }
  return found.length ? found : null
}

export function rowsOf(node: TreeNode, look: Lookup): FileEntry[] | null {
  if (look.files.length === 0) return null
  if (node.type === "paragraph") return only(node, look)
  if (node.type !== "list") return null
  const items = (node.children ?? []).map((item) => {
    const [first, ...more] = item.children ?? []
    const plain = first?.type === "paragraph" && more.length === 0 && item.checked == null
    return plain ? only(first, look) : null
  })
  return items.length && items.every(Boolean) ? (items.flat() as FileEntry[]) : null
}

// The ids of every attached file a tree names.
export function mentioned(node: TreeNode, look: Lookup, into = new Set<string>()): Set<string> {
  const file = fileOf(node, look)
  if (file) into.add(file.id)
  else if (node.type === "text") {
    for (const run of textRuns(String(node.value ?? ""), look)) {
      if ("file" in run) into.add(run.file.id)
    }
  }
  for (const child of node.children ?? []) mentioned(child, look, into)
  return into
}

// The files no block's text names, which are listed at the end of the page.
export function unmentioned(blocks: { tree: TreeNode }[], files: FileEntry[]): FileEntry[] {
  const named = new Set<string>()
  for (const block of blocks) mentioned(block.tree, { files, base: "" }, named)
  return files.filter((f) => !named.has(f.id))
}

// How a file's relative links are read: from its own folder.
export function lookupIn(files: FileEntry[], path: string): Lookup {
  return { files, base: path.slice(0, path.lastIndexOf("/") + 1), inFile: true }
}
