// What the shared MCP server needs read from this checkout: the chat card and picture bytes.
import { readFileSync } from "node:fs"
import { cardView } from "@threadwrangler/mcp"

// The view must be one self-contained document, so its two typefaces travel inside it.
const font = (name: string) =>
  readFileSync(new URL(`../../design/fonts/${name}.woff2`, import.meta.url)).toString("base64")

export const readCardView = () =>
  cardView(
    readFileSync(new URL("../../packages/mcp/src/card.html", import.meta.url), "utf8"),
    font("newsreader-latin-opsz-normal"),
    font("hanken-grotesk-latin-wght-normal"),
  )

export const readAsset = (path: string): Uint8Array => readFileSync(path)
