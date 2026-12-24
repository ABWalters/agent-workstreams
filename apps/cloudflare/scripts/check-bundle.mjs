// Fails when the production bundle contains the dev sender, which prints sign-in codes.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const dir = process.argv[2]
const files = readdirSync(dir).filter((name) => name.endsWith(".js"))
if (files.length === 0) throw new Error(`no bundle in ${dir}`)
if (
  files.some((name) => readFileSync(join(dir, name), "utf8").includes("threadwrangler dev-sender"))
) {
  console.error("the production bundle contains the dev sender")
  process.exit(1)
}
