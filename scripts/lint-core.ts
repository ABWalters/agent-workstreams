// Core guard. Views render what packages/core tells them, so a view never calls the hub itself;
// and packages/ imports nothing from outside itself but what is listed here.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const root = join(import.meta.dir, "..")

// Views of areas that have not moved into the core yet. Only ever remove lines.
const NOT_MOVED = ["src/ui/Archive.tsx", "src/ui/Page.tsx", "src/ui/components/DiffBlock.tsx"]
const HUB_CALL = /\bfetch\s*\(|\/api\//

const ALLOWED: Record<string, string[]> = {
  contract: [],
  core: ["@threadwrangler/contract", "@tanstack/query-core"],
}
const IMPORT = /\b(?:from|import)\s*\(?\s*"([^"]+)"/g

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === "node_modules") return []
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

const problems: string[] = []
for (const file of files(join(root, "src/ui"))) {
  const name = relative(root, file)
  if (!name.endsWith(".tsx") || NOT_MOVED.includes(name)) continue
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      if (HUB_CALL.test(line)) problems.push(`${name}:${i + 1} a view calls the hub`)
    })
}
for (const [pkg, allowed] of Object.entries(ALLOWED)) {
  for (const file of files(join(root, "packages", pkg, "src"))) {
    for (const [, from] of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const local = from?.startsWith("./")
      if (!local && !allowed.includes(from ?? ""))
        problems.push(`${relative(root, file)} imports ${from}`)
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"))
  console.error("Hub calls and logic belong in packages/core (see AGENTS.md).")
  process.exit(1)
}
console.log("core lint: ok")
