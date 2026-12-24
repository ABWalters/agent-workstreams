import { readFileSync, renameSync, writeFileSync } from "node:fs"

// A small JSON file only this user can read, written whole and renamed into place.
export function readJsonFile<T extends object>(path: string): Partial<T> {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"))
    return typeof value === "object" && value !== null ? (value as Partial<T>) : {}
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      // The name only: a parse error quotes the file's own text, which may be a secret.
      console.error(`threadwrangler: ignoring an unreadable ${path.split("/").pop()}`)
    }
    return {}
  }
}

export function writeJsonFile(path: string, value: unknown): void {
  const temp = `${path}.tmp`
  writeFileSync(temp, JSON.stringify(value), { mode: 0o600 })
  renameSync(temp, path)
}
