import remarkGfm from "remark-gfm"
import remarkMdx from "remark-mdx"
import remarkParse from "remark-parse"
import { unified } from "unified"

// Parses MDX into an mdast tree with JSX, GFM tables and no raw HTML. Syntax errors throw with
// a 1-based `line`, which the caller reports against the block.
const processor = unified().use(remarkParse).use(remarkMdx).use(remarkGfm)

export function parseMdx(source: string) {
  return processor.parse(source)
}
