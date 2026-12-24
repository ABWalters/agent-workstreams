import { renameSync, writeFileSync } from "node:fs"

// Writes `data` to a temp file beside `path`, then renames it over `path`.
export function writeAtomic(path: string, data: string | Buffer): void {
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, data)
  renameSync(tmp, path)
}
