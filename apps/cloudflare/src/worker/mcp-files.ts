// The files the shared MCP server needs, bundled into the Worker (see `rules` in wrangler.jsonc).
import { cardView } from "@status-hub/mcp"
import sans from "../../../../design/fonts/hanken-grotesk-latin-wght-normal.woff2"
import serif from "../../../../design/fonts/newsreader-latin-opsz-normal.woff2"
import card from "../../../../packages/mcp/src/card.html"
import cleanup from "../../../../skills/workstream-cleanup/SKILL.md"
import workstreams from "../../../../skills/workstreams/SKILL.md"

const base64 = (bytes: ArrayBuffer) => Buffer.from(bytes).toString("base64")

export const prompts = [
  { name: "workstream-cleanup", text: cleanup },
  { name: "workstreams", text: workstreams },
]
export const readCard = () => cardView(card, base64(serif), base64(sans))
