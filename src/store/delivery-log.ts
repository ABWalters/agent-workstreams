// The delivery log: <root>/delivery.jsonl (packages/rules/src/log.ts says what a line holds). An
// error is also printed with its message, which stays on this machine and out of the file.
import { join } from "node:path"
import type { LogLine, LogSink } from "@threadwrangler/rules"
import { appendLine, readLines } from "./jsonl.ts"

const file = (root: string) => join(root, "delivery.jsonl")

export const deliveryLog =
  (root: string): LogSink =>
  (line, cause) => {
    appendLine(file(root), line)
    if (cause !== undefined) console.error(`threadwrangler: ${line.where ?? line.event}`, cause)
  }

export const readDeliveries = (root: string) => readLines<LogLine>(file(root))
