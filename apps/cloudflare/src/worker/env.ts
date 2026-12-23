import type { AuthEnv } from "../auth/auth.ts"
import type { HubObject } from "./hub-object.ts"

export type Env = AuthEnv & {
  HUB: DurableObjectNamespace<HubObject>
  // How long a reply is held before an agent hears of it (default 5000).
  HOLD_MS?: string
  // The built viewer.
  ASSETS: Fetcher
  // Production mail; the dev environment has neither.
  EMAIL?: SendEmail
  EMAIL_FROM?: string
}

declare global {
  // Set by wrangler's `define`: true only for `--env dev` and the tests.
  const __DEV_SENDER__: boolean
  namespace Cloudflare {
    interface Env {
      HUB: DurableObjectNamespace<HubObject>
      DB: D1Database
      PUBLIC_ORIGIN: string
      BETTER_AUTH_SECRET: string
      OWNER_EMAIL: string
      HOLD_MS?: string
      ASSETS: Fetcher
      EMAIL?: SendEmail
      EMAIL_FROM?: string
    }
  }
}
