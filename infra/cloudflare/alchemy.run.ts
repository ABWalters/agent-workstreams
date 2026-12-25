// The hosted hub on Cloudflare. Values that are yours come from a private file, never the repo;
// see README.md. apps/cloudflare/wrangler.jsonc stays the source for the shared settings.
import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

const app = join(import.meta.dirname, "../../apps/cloudflare")
// Full-line comments are the only thing wrangler.jsonc adds to JSON.
const wrangler = JSON.parse(
  readFileSync(join(app, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""),
)

type Private = {
  publicOrigin: string
  ownerEmail: string
  turnstileDomains?: string[]
  // Where the auth database and each account's hub are kept. Choosing it on a hub that has data
  // needs the one-time copy (README.md).
  jurisdiction?: "eu" | "fedramp"
  // A custom domain for the Worker, in a zone of the same account. publicOrigin must be it.
  domain?: string
  // false turns the workers.dev address off.
  workersDev?: boolean
  // At least 32 random characters. Offers the one-time copy of the old hub to who sends it.
  copyToken?: string
}
const privateFile =
  process.env.THREADWRANGLER_DEPLOY_CONFIG ?? join(homedir(), ".config/threadwrangler/deploy.json")
const mine: Private = JSON.parse(readFileSync(privateFile, "utf8"))
if (!mine.publicOrigin || !mine.ownerEmail)
  throw new Error(`${privateFile}: publicOrigin and ownerEmail are required`)
if (mine.domain && new URL(mine.publicOrigin).hostname !== mine.domain)
  throw new Error(`${privateFile}: publicOrigin must be https://<domain>`)
const { jurisdiction } = mine
// State holds secrets, so it must not default to a folder inside the checkout.
if (!process.env.ALCHEMY_DIR) throw new Error("set ALCHEMY_DIR, or use the package's scripts")

const [limit] = wrangler.ratelimits
const [database] = wrangler.d1_databases
const [hub] = wrangler.durable_objects.bindings

export default Alchemy.Stack(
  "Threadwrangler",
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    // Retained: destroying the stack must never delete accounts, threads or the sign-in widget.
    // A database cannot move, so a jurisdiction is a second one. The first is retained.
    const db = yield* Cloudflare.D1.Database(
      { eu: "AuthEu", fedramp: "AuthFedramp", none: "Auth" }[jurisdiction ?? "none"],
      {
        name: jurisdiction ? `${database.database_name}-${jurisdiction}` : database.database_name,
        ...(jurisdiction ? { jurisdiction } : {}),
        migrations: join(app, database.migrations_dir),
      },
    ).pipe(Alchemy.RemovalPolicy.retain())

    const widget = yield* Cloudflare.Turnstile.Widget("Login", {
      name: `${wrangler.name}-login`,
      domains: mine.turnstileDomains ?? [new URL(mine.publicOrigin).hostname],
      mode: "managed",
    }).pipe(Alchemy.RemovalPolicy.retain())

    const worker = yield* Cloudflare.Worker("Hub", {
      name: wrangler.name,
      main: join(app, wrangler.main),
      compatibility: {
        date: wrangler.compatibility_date,
        flags: wrangler.compatibility_flags,
      },
      workersDev: {
        enabled: mine.workersDev ?? wrangler.workers_dev,
        previewsEnabled: wrangler.preview_urls,
      },
      observability: {
        enabled: true,
        redactQueryString: wrangler.observability.redact_query_string,
        logs: {
          enabled: wrangler.observability.logs.enabled,
          invocationLogs: wrangler.observability.logs.invocation_logs,
          headSamplingRate: wrangler.observability.logs.head_sampling_rate,
        },
        traces: { enabled: wrangler.observability.traces.enabled },
      },
      ...(mine.domain ? { domain: mine.domain } : {}),
      rules: wrangler.rules.map((rule: { type: "Text" | "Data"; globs: string[] }) => ({
        type: rule.type,
        // The imports reach outside the entry's folder.
        globs: rule.globs.flatMap((glob) => [glob, `../../../../${glob}`]),
      })),
      build: { input: { transform: { define: wrangler.define } } },
      assets: {
        directory: join(app, wrangler.assets.directory),
        runWorkerFirst: wrangler.assets.run_worker_first,
        htmlHandling: wrangler.assets.html_handling,
      },
      // BETTER_AUTH_SECRET and EMAIL_FROM are deliberately absent: `wrangler secret put` owns
      // them, and Alchemy leaves secrets it did not upload alone.
      env: {
        DB: db,
        HUB: Cloudflare.DurableObject(hub.name, { className: hub.class_name }),
        EMAIL: Cloudflare.Email.SendEmail("EMAIL", { destinationAddress: mine.ownerEmail }),
        AUTH_LIMIT: Cloudflare.RateLimit(limit.name, {
          namespaceId: limit.namespace_id,
          simple: limit.simple,
        }),
        PUBLIC_ORIGIN: Redacted.make(mine.publicOrigin),
        OWNER_EMAIL: Redacted.make(mine.ownerEmail),
        TURNSTILE_SITE_KEY: widget.sitekey.pipe(Output.map((key) => Redacted.make(key))),
        TURNSTILE_SECRET: widget.secret,
        ...(jurisdiction ? { HUB_JURISDICTION: jurisdiction } : {}),
        ...(mine.copyToken ? { COPY_OLD_HUB: Redacted.make(mine.copyToken) } : {}),
      },
    }).pipe(Alchemy.RemovalPolicy.retain())

    return { url: worker.url }
  }),
)
