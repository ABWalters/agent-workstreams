// The files the shared MCP server needs, bundled into the Worker (see `rules` in wrangler.jsonc).
import { cardView } from "@threadwrangler/mcp"
import sans from "../../../../design/fonts/hanken-grotesk-latin-wght-normal.woff2"
import serif from "../../../../design/fonts/newsreader-latin-opsz-normal.woff2"
import card from "../../../../packages/mcp/src/card.html"
import cleanup from "../../../../skills/thread-cleanup/SKILL.md"
import threads from "../../../../skills/threads/SKILL.md"

const base64 = (bytes: ArrayBuffer) => Buffer.from(bytes).toString("base64")

export const prompts = [
  { name: "thread-cleanup", text: cleanup },
  { name: "threads", text: threads },
]
export const readCard = () => cardView(card, base64(serif), base64(sans))
