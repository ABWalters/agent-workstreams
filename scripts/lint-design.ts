// Design guard: colours live only in src/ui/theme.css, and components use token classes. Fails
// on a raw colour or an arbitrary Tailwind value (`bg-[#fff]`, `p-[13px]`) anywhere else in src/ui.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const root = join(import.meta.dir, "..")
const UI = join(root, "src/ui")
const TOKENS = join(UI, "theme.css")

const RAW_COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/
const ARBITRARY = /\b[a-z][a-z0-9-]*-\[[^\]\s]+\]/

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

const problems: string[] = []
for (const file of files(UI)) {
  if (!/\.(tsx?|css)$/.test(file) || file === TOKENS) continue
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      if (RAW_COLOUR.test(line)) problems.push(`${relative(root, file)}:${i + 1} raw colour`)
      if (ARBITRARY.test(line))
        problems.push(`${relative(root, file)}:${i + 1} arbitrary Tailwind value`)
    })
}

if (problems.length > 0) {
  console.error(problems.join("\n"))
  console.error("Move colours to src/ui/theme.css and use token classes (see DESIGN.md).")
  process.exit(1)
}
console.log("design lint: ok")
