// A log of JSON lines in the data root, rotated once to .1, so it never exceeds about twice
// MAX_BYTES.
import { appendFileSync, existsSync, readFileSync, renameSync, statSync } from "node:fs"

export const MAX_BYTES = 1_000_000

export function appendLine(path: string, value: unknown, maxBytes = MAX_BYTES): void {
  try {
    if (existsSync(path) && statSync(path).size >= maxBytes) renameSync(path, `${path}.1`)
    appendFileSync(path, `${JSON.stringify(value)}\n`, { mode: 0o600 })
  } catch (error) {
    // A log must never fail the work it records.
    console.error(`threadwrangler: could not write ${path}: ${(error as Error).message}`)
  }
}

export function readLines<T>(path: string): T[] {
  return [`${path}.1`, path].flatMap((file) => {
    let text: string
    try {
      text = readFileSync(file, "utf8")
    } catch {
      return []
    }
    return text.split("\n").flatMap((line) => {
      try {
        return line ? [JSON.parse(line) as T] : []
      } catch {
        return []
      }
    })
  })
}
