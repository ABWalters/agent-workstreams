#!/usr/bin/env bun
import { explain } from "./explain.ts"
import { exportCommand } from "./export.ts"

const [command, ...args] = process.argv.slice(2)
const [thread, ...rest] = args
if (command !== "export" && (command !== "explain" || !thread)) {
  console.error("usage: threadwrangler explain <thread> [--all] | export [--out <file>]")
  process.exit(2)
}
try {
  console.log(
    command === "export"
      ? exportCommand(args)
      : explain(thread as string, { all: rest.includes("--all") }),
  )
} catch (error) {
  console.error(`threadwrangler: ${(error as Error).message}`)
  process.exit(1)
}
