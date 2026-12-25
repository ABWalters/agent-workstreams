import type { AuthEnv } from "../auth/auth.ts"
import type { HubObject } from "./hub-object.ts"

export type Env = AuthEnv & {
  HUB: DurableObjectNamespace<HubObject>
  // How long a reply is held before an agent hears of it (default 5000).
  HOLD_MS?: string
  // Keeps accounts' hubs inside one jurisdiction ("eu"). Never set it on a hub with data without
  // copying: the same account then names a different, empty object.
  HUB_JURISDICTION?: DurableObjectJurisdiction
  // A random token that offers the one-time copy of the hub from before accounts.
  COPY_OLD_HUB?: string
  // The built viewer.
  ASSETS: Fetcher
  // The send-code form's human check. Required in production.
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET?: string
  // Requests per caller on the sign-in routes.
  AUTH_LIMIT?: RateLimit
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
      HUB_JURISDICTION?: DurableObjectJurisdiction
      COPY_OLD_HUB?: string
      ASSETS: Fetcher
      TURNSTILE_SITE_KEY?: string
      TURNSTILE_SECRET?: string
      AUTH_LIMIT?: RateLimit
      EMAIL?: SendEmail
      EMAIL_FROM?: string
    }
  }
}
