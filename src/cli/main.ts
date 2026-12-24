#!/usr/bin/env bun
import { explain } from "./explain.ts"

const [command, thread, ...rest] = process.argv.slice(2)
if (command !== "explain" || !thread) {
  console.error("usage: threadwrangler explain <thread> [--all]")
  process.exit(2)
}
try {
  console.log(explain(thread, { all: rest.includes("--all") }))
} catch (error) {
  console.error(`threadwrangler: ${(error as Error).message}`)
  process.exit(1)
}
