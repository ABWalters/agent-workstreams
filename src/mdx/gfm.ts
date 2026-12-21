// GitHub-flavoured Markdown the viewer needs resolved before it renders: reference links, heading
// anchors, alerts (`> [!NOTE]`), footnotes and images. This runs on the parsed tree at write time,
// so the stored tree is self-contained and the viewer stays a plain renderer.
export type Node = {
  type: string
  children?: Node[]
  value?: string
  url?: string
  alt?: string | null
  identifier?: string
  position?: { start: { line: number } }
  [key: string]: unknown
}

export const ALERT_KINDS = ["note", "tip", "important", "warning", "caution"] as const
const ALERT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\r?\n?/i

type Fail = (node: Node, message: string) => never

// A GitHub-style slug: lower case, punctuation dropped, spaces to hyphens.
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-")
}

const plain = (node: Node): string =>
  node.children ? node.children.map(plain).join("") : String(node.value ?? "")

const safeId = (text: string) => text.replace(/[^A-Za-z0-9_-]/g, "-")

// Rewrites `root` in place. Returns the asset names that Markdown images point at. A `strict` call
// (a write) refuses an image that is not an uploaded picture; a read shows such a stored image as
// its alt text, so a block saved before the rule still loads.
export function resolveGfm(
  root: Node,
  block: string,
  fail: Fail,
  imageAsset: RegExp,
  strict = true,
): string[] {
  const assets: string[] = []
  const definitions = new Map<string, { url: string; title?: string | null }>()
  const footnotes = new Map<string, Node>()
  // Heading ids already used in this block, and the id each plain slug resolves to for `#slug` links.
  const used = new Set<string>()
  const anchors = new Map<string, string>()
  const order: { identifier: string; refs: string[] }[] = []
  const prefix = safeId(block)

  // Pass 1: collect definitions and footnote bodies, and take them out of the tree.
  const collect = (node: Node) => {
    if (!node.children) return
    node.children = node.children.filter((child) => {
      if (child.type === "definition" && child.identifier) {
        if (!definitions.has(child.identifier)) {
          definitions.set(child.identifier, {
            url: String(child.url ?? ""),
            title: child.title as string | null,
          })
        }
        return false
      }
      if (child.type === "footnoteDefinition" && child.identifier) {
        footnotes.set(child.identifier, child)
        return false
      }
      return true
    })
    for (const child of node.children) collect(child)
  }
  collect(root)

  const refFor = (identifier: string): { n: number; ref: string; target: string } | null => {
    if (!footnotes.has(identifier)) return null
    let index = order.findIndex((o) => o.identifier === identifier)
    if (index < 0) index = order.push({ identifier, refs: [] }) - 1
    const entry = order[index] as { identifier: string; refs: string[] }
    const n = index + 1
    const ref = `fnref-${prefix}-${n}${entry.refs.length ? `-${entry.refs.length + 1}` : ""}`
    entry.refs.push(ref)
    return { n, ref, target: `fn-${prefix}-${n}` }
  }

  // Pass 2: resolve in document order.
  const visit = (node: Node) => {
    if (node.type === "heading") {
      const base = slug(plain(node)) || "section"
      let candidate = base
      for (let n = 1; used.has(candidate); n++) candidate = `${base}-${n}`
      used.add(candidate)
      if (!anchors.has(base)) anchors.set(base, candidate)
      if (!anchors.has(candidate)) anchors.set(candidate, candidate)
      // The block name keeps the id unique on a page that holds many blocks.
      node.id = `${prefix}:${candidate}`
    }
    if (node.type === "blockquote") {
      const alert = alertOf(node)
      if (alert) {
        node.type = "alert"
        node.kind = alert
      }
    }
    if (node.type === "linkReference" || node.type === "imageReference") {
      const def = definitions.get(String(node.identifier))
      if (def && node.type === "linkReference") {
        node.type = "link"
        node.url = def.url
      } else if (def) {
        node.type = "image"
        node.url = def.url
      }
    }
    if (node.type === "footnoteReference") {
      const hit = refFor(String(node.identifier))
      if (hit) Object.assign(node, hit)
      else {
        node.type = "text"
        node.value = `[^${String(node.label ?? node.identifier)}]`
      }
    }
    if (node.type === "image") {
      const url = String(node.url ?? "")
      if (!imageAsset.test(url) && !strict) {
        node.type = "text"
        node.value = String(node.alt ?? "")
        delete node.url
        return
      }
      if (!imageAsset.test(url)) {
        fail(
          node,
          "a Markdown image must name an uploaded picture: put_asset returns a name such as " +
            "4f2a9c0b1d3e.png, written ![alt](4f2a9c0b1d3e.png). Remote images are blocked by " +
            'the page. For an inline drawing use a fenced svg block or <Image svg="…" />',
        )
      }
      node.asset = url
      assets.push(url)
    }
    for (const child of node.children ?? []) visit(child)
  }
  visit(root)

  // Footnote bodies, in order of first reference (a body may cite another footnote).
  const items: Node[] = []
  for (let i = 0; i < order.length; i++) {
    const entry = order[i] as { identifier: string; refs: string[] }
    const body = footnotes.get(entry.identifier) as Node
    visit(body)
    items.push({
      type: "footnoteItem",
      n: i + 1,
      id: `fn-${prefix}-${i + 1}`,
      backs: entry.refs,
      children: body.children ?? [],
    })
  }
  if (items.length) {
    root.children = [...(root.children ?? []), { type: "footnotes", children: items }]
  }
  // A `[text](#heading)` link of this block points at that heading's page-unique id.
  const relink = (node: Node) => {
    if (node.type === "link" && typeof node.url === "string" && node.url.startsWith("#")) {
      const target = anchors.get(node.url.slice(1))
      if (target) node.url = `#${prefix}:${target}`
    }
    for (const child of node.children ?? []) relink(child)
  }
  relink(root)
  return assets
}

// The alert kind of a blockquote that starts `[!KIND]`; the marker is removed from the tree.
function alertOf(quote: Node): (typeof ALERT_KINDS)[number] | null {
  const first = quote.children?.[0]
  const text = first?.type === "paragraph" ? first.children?.[0] : undefined
  if (!first || text?.type !== "text") return null
  const hit = ALERT.exec(String(text.value ?? ""))
  if (!hit) return null
  text.value = String(text.value).slice(hit[0].length)
  if (!text.value) first.children?.shift()
  if (first.children?.length === 0) quote.children?.shift()
  return (hit[1] ?? "").toLowerCase() as (typeof ALERT_KINDS)[number]
}
