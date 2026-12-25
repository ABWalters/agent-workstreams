// The layers of the shared packages and the hosted Worker, and what each may import. A file in a
// guarded folder that fits no layer is an error too, so a new folder has to be placed here.

type Layer = { dir: string; layers: string[]; packages: RegExp | null }

const WORKER = "apps/cloudflare/src"
// Only these may touch the Workers runtime.
const RUNTIME = /^cloudflare:/

export const LAYERS: Record<string, Layer> = {
  contract: { dir: "packages/contract/src", layers: [], packages: null },
  // The agent-facing text, read from its Markdown files. No code of its own depends on anything.
  guidance: { dir: "packages/guidance/src", layers: [], packages: null },
  pages: {
    dir: "packages/pages/src",
    layers: ["contract"],
    packages: /^(pele|remark-.*|unified|node:crypto)$/,
  },
  rules: {
    dir: "packages/rules/src",
    layers: ["contract", "pages", "core", "guidance"],
    // Both exist on bun and on Workers.
    packages: /^node:(crypto|path)$/,
  },
  "shared-mcp": {
    dir: "packages/mcp/src",
    layers: ["contract", "rules", "guidance"],
    packages: /^(@modelcontextprotocol\/server(\/.*)?|zod)$/,
  },
  storage: { dir: `${WORKER}/storage`, layers: ["contract", "rules"], packages: null },
  http: {
    dir: `${WORKER}/http`,
    layers: ["contract", "rules"],
    packages: /^(hono(\/.*)?|zod)$/,
  },
  mcp: {
    dir: `${WORKER}/mcp`,
    layers: ["contract", "rules", "shared-mcp"],
    packages: /^(@modelcontextprotocol\/server(\/.*)?|zod)$/,
  },
  webhook: { dir: `${WORKER}/webhook`, layers: ["contract", "rules"], packages: null },
  auth: {
    dir: `${WORKER}/auth`,
    layers: ["contract", "rules"],
    packages: /^(better-auth(\/.*)?|@better-auth\/.*)$/,
  },
  ui: { dir: `${WORKER}/ui`, layers: ["contract"], packages: null },
  worker: {
    dir: `${WORKER}/worker`,
    layers: ["contract", "rules", "shared-mcp", "storage", "http", "mcp", "webhook", "auth", "ui"],
    packages: RUNTIME,
  },
}

const WORKSPACE: Record<string, string> = {
  "@threadwrangler/contract": "contract",
  "@threadwrangler/pages": "pages",
  "@threadwrangler/rules": "rules",
  "@threadwrangler/mcp": "shared-mcp",
  "@threadwrangler/core": "core",
  "@threadwrangler/guidance": "guidance",
}

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)["']([^"']+)["']/gm

const layerOf = (path: string) =>
  Object.keys(LAYERS).find((name) => path.startsWith(`${LAYERS[name]?.dir}/`))

export function checkImports(path: string, source: string): string[] {
  const name = layerOf(path)
  if (!name) return [`${path}: in no layer; add its folder to scripts/boundaries.ts`]
  const layer = LAYERS[name] as Layer
  const problems: string[] = []
  for (const [, spec = ""] of source.matchAll(IMPORT)) {
    // Text and font files are content, not code.
    if (/\.(md|html|woff2)$/.test(spec)) continue
    let target: string | undefined
    if (spec.startsWith(".")) {
      target = layerOf(new URL(spec, `file:///${path}`).pathname.slice(1)) ?? "outside"
    } else {
      target = WORKSPACE[spec.split("/").slice(0, 2).join("/")]
      if (!target && layer.packages?.test(spec)) continue
      target ??= `package ${spec}`
    }
    if (target === name || layer.layers.includes(target)) continue
    problems.push(`${path}: ${name} may not import ${spec} (${target})`)
  }
  return problems
}
