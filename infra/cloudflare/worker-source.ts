// How the deploy bundles the Worker, shared by alchemy.run.ts and scripts/check-bundle.ts, so the
// check builds what is deployed. apps/cloudflare/wrangler.jsonc stays the source.
import { readFileSync } from "node:fs"
import { join } from "node:path"

export const app = join(import.meta.dirname, "../../apps/cloudflare")
// Full-line comments are the only thing wrangler.jsonc adds to JSON.
export const wrangler = JSON.parse(
  readFileSync(join(app, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""),
)

// Markdown is inlined as a string. As a separate Text module rolldown would keep the
// `with { type: "text" }` of packages/guidance on the import, and workerd refuses to start.
const inlined = "**/*.md"

export const workerSource = {
  main: join(app, wrangler.main),
  compatibility: {
    date: wrangler.compatibility_date,
    flags: wrangler.compatibility_flags,
  },
  rules: wrangler.rules.map((rule: { type: "Text" | "Data"; globs: string[] }) => ({
    type: rule.type,
    // The imports reach outside the entry's folder.
    globs: rule.globs
      .filter((glob) => glob !== inlined)
      .flatMap((glob) => [glob, `../../../../${glob}`]),
  })),
  build: {
    input: {
      transform: { define: wrangler.define },
      moduleTypes: { ".md": "text" as const },
    },
  },
}
