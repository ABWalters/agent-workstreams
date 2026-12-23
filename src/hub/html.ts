// An inline <Html> block holds raw HTML and CSS, which is not MDX: braces and bare tags would break
// the parser. The hub keeps the body as an asset and stores only a self-closing <Html file= .../>,
// which the MDX dialect accepts. A block that is not inline is returned as it is.

import { HTML_HEIGHT } from "@status-hub/pages/mdx"
import { HubError } from "@status-hub/rules"
import { storeHtml } from "./assets.ts"

const INLINE = /^\s*<Html\b([^>]*)>([\s\S]*)<\/Html>\s*$/
const DEFAULT_HEIGHT = "420"

export function inlineHtml(dir: string, source: string): string | null {
  const match = INLINE.exec(source)
  if (!match) return null
  const attrs = match[1] ?? ""
  const body = match[2] ?? ""
  const height = /\sheight="([^"]*)"/.exec(` ${attrs}`)?.[1] ?? DEFAULT_HEIGHT
  if (attrs.replace(/\s*height="[^"]*"/, "").trim() !== "")
    throw new HubError("<Html> takes only height= before its inline content")
  if (!HTML_HEIGHT.test(height))
    throw new HubError("Html height is a whole number of pixels from 40 to 2000")
  return `<Html file="${storeHtml(dir, body)}" height="${height}" />`
}
