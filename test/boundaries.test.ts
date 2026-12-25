import { describe, expect, test } from "bun:test"
import { checkImports } from "../scripts/boundaries.ts"

describe("import boundaries", () => {
  const http = "apps/cloudflare/src/http/app.ts"

  test("an adapter may use the shared packages and its own libraries", () => {
    const source = `import { Hono } from "hono"
import type { HubPort } from "@threadwrangler/rules"
import { x } from "./other.ts"`
    expect(checkImports(http, source)).toEqual([])
  })

  test("an adapter may not reach storage, the local server or the runtime", () => {
    for (const spec of [
      "../storage/sqlite-store.ts",
      "../../../../src/hub/hub.ts",
      "cloudflare:workers",
    ]) {
      expect(checkImports(http, `import { a } from "${spec}"`)).toHaveLength(1)
    }
  })

  test("the rules stay free of runtimes and libraries", () => {
    const path = "packages/rules/src/service.ts"
    for (const source of [
      `import fs from "node:fs"`,
      `export * from "zod"`,
      `import("bun:sqlite")`,
    ]) {
      expect(checkImports(path, source)).toHaveLength(1)
    }
  })

  test("a folder nobody placed is an error", () => {
    expect(checkImports("apps/cloudflare/src/misc/a.ts", "")).toHaveLength(1)
  })
})
