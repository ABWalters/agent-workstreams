// Runs in local workerd (miniflare): no Cloudflare account or credentials. The values below are
// test-only and are not the real secrets.
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin"
import { defineConfig } from "vitest/config"

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc", environment: "dev" },
      miniflare: {
        bindings: {
          PUBLIC_ORIGIN: "https://hub.example.com",
          BETTER_AUTH_SECRET: "test-only-secret-0123456789abcdef0123456789",
          OWNER_EMAIL: "owner@example.com",
          HOLD_MS: "200",
          TURNSTILE_SITE_KEY: "test-site-key",
          TURNSTILE_SECRET: "test-turnstile-secret",
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
        },
      },
    }),
  ],
  test: {
    setupFiles: ["./test/setup.ts"],
    // With the cache on, a later test file gets every transformed module in one message, which
    // passes workerd's 32 MiB limit and kills the runner: cloudflare/workers-sdk#16349.
    fsModuleCache: false,
    // The diagram renderer is one large module. Unbundled, it is too big a message for the test
    // runner to hand to workerd when CI is set.
    deps: { optimizer: { ssr: { enabled: true, include: ["pele"] } } },
  },
}))
