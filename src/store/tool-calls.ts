// The tool-call log: <root>/tool-calls.jsonl.
import { join } from "node:path"
import type { ToolCall } from "@threadwrangler/mcp"
import { appendLine, MAX_BYTES, readLines } from "./jsonl.ts"

export { MAX_BYTES }

const file = (root: string) => join(root, "tool-calls.jsonl")

export const toolLog =
  (root: string, maxBytes = MAX_BYTES) =>
  (call: ToolCall) =>
    appendLine(file(root), call, maxBytes)

export const readToolCalls = (root: string) => readLines<ToolCall>(file(root))
