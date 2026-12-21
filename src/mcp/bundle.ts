// The card bundle is built by `vite build --mode card` into dist/card/card.html. Missing means the
// build was skipped; the resource then says so instead of failing the whole server.
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const CARD_PATH = join(here, "../../dist/card/card.html")

export function readCardBundle(path: string = CARD_PATH): string {
  if (!existsSync(path)) {
    return "<!doctype html><p>status-hub card bundle is missing; run the app build.</p>"
  }
  return readFileSync(path, "utf8")
}
