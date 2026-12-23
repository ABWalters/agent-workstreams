// Fails when a file imports across a layer it may not (scripts/boundaries.ts).
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { checkImports } from "./boundaries.ts"

const root = join(import.meta.dir, "..")
const GUARDED = [
  "packages/contract/src",
  "packages/rules/src",
  "packages/mcp/src",
  "apps/cloudflare/src",
]

const problems = GUARDED.filter((dir) => existsSync(join(root, dir))).flatMap((dir) =>
  (readdirSync(join(root, dir), { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file))
    .flatMap((file) => {
      const path = `${dir}/${file}`
      return checkImports(path, readFileSync(join(root, path), "utf8"))
    }),
)

if (problems.length > 0) {
  console.error(problems.join("\n"))
  process.exit(1)
}
