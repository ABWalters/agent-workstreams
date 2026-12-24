// The tool-call log: <root>/tool-calls.jsonl, rotated once to .1, so it never exceeds about twice
// MAX_BYTES.
import { appendFileSync, existsSync, readFileSync, renameSync, statSync } from "node:fs"
import { join } from "node:path"
import type { ToolCall } from "@threadwrangler/mcp"

export const MAX_BYTES = 1_000_000

const file = (root: string) => join(root, "tool-calls.jsonl")

export function toolLog(root: string, maxBytes = MAX_BYTES): (call: ToolCall) => void {
  return (call) => {
    try {
      const path = file(root)
      if (existsSync(path) && statSync(path).size >= maxBytes) renameSync(path, `${path}.1`)
      appendFileSync(path, `${JSON.stringify(call)}\n`, { mode: 0o600 })
    } catch (error) {
      // A log must never fail a tool call.
      console.error(`threadwrangler: could not log a tool call: ${(error as Error).message}`)
    }
  }
}

export function readToolCalls(root: string): ToolCall[] {
  return [`${file(root)}.1`, file(root)].flatMap((path) => {
    let text: string
    try {
      text = readFileSync(path, "utf8")
    } catch {
      return []
    }
    return text.split("\n").flatMap((line) => {
      try {
        return line ? [JSON.parse(line) as ToolCall] : []
      } catch {
        return []
      }
    })
  })
}
