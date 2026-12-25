// Builds the Worker with Alchemy's own bundler and starts it in local workerd. Wrangler bundles
// differently, so its build passing says nothing about the deploy. Needs no account.
import { WorkerBundle, workerBundleOptions } from "@alchemy.run/cloudflare/Workers/Sources/Rolldown"
import * as NodeServices from "@effect/platform-node/NodeServices"
import type { BundleOutput } from "alchemy/Bundle/Bundle"
import * as Effect from "effect/Effect"
import { convertV4MiniflareOptions, Miniflare } from "miniflare"
import { workerSource, wrangler } from "../worker-source.ts"

const { files } = await Effect.runPromise(
  Effect.gen(function* () {
    const bundler = yield* WorkerBundle
    return yield* bundler.build(
      workerBundleOptions({
        id: "Hub",
        props: { ...workerSource, isExternal: true },
        compatibility: workerSource.compatibility,
        stack: { name: "Threadwrangler", stage: "check" },
      }),
    )
  }).pipe(Effect.provide(NodeServices.layer)) as Effect.Effect<BundleOutput>,
)

// The type the upload gives a file: the bundler's own, else what its extension says.
type ModuleType = "ESModule" | "Text" | "Data" | "CompiledWasm"
function moduleType(file: { path: string; type?: string }): ModuleType {
  if (file.type) return file.type as ModuleType
  if (/\.m?js$/.test(file.path)) return "ESModule"
  if (/\.(txt|html|sql)$/.test(file.path)) return "Text"
  return "Data"
}

const [hub] = wrangler.durable_objects.bindings
const worker = new Miniflare(
  convertV4MiniflareOptions({
    compatibilityDate: workerSource.compatibility.date,
    compatibilityFlags: workerSource.compatibility.flags,
    modulesRoot: "/",
    modules: files
      .filter((file) => !file.path.endsWith(".map"))
      .map((file) => ({ type: moduleType(file), path: `/${file.path}`, contents: file.content })),
    durableObjects: { [hub.name]: { className: hub.class_name, useSQLite: true } },
  }),
)
try {
  await worker.ready
  console.log(`The deploy bundle starts in workerd (${files.length} files).`)
} finally {
  await worker.dispose()
}
