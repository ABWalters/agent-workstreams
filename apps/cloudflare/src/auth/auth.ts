// Better Auth on D1: one-time codes by email for one allowlisted address, and the OAuth server
// that MCP clients sign in with. Sign-up is off; the only user row is the owner's, made when the
// owner first asks for a code.
import { cimd } from "@better-auth/cimd"
import { mcp } from "@better-auth/mcp"
import { logLine } from "@threadwrangler/rules"
import { betterAuth } from "better-auth"
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api"
import { emailOTP, jwt } from "better-auth/plugins"
import { APP_SCOPE, appClientId, appResource, checkAppGrant } from "./app-client.ts"
import { clientMetadataFetch, isAllowedClient } from "./clients.ts"
import type { EmailSender } from "./email.ts"
import { mayUse } from "./may-use.ts"

export type AuthEnv = {
  DB: D1Database
  // The address people and agents reach the hub at, without a trailing slash.
  PUBLIC_ORIGIN: string
  BETTER_AUTH_SECRET: string
  // The only address that may sign in. A secret: never in a file that is committed.
  OWNER_EMAIL: string
}

// Lifetimes, in seconds. A browser session is not extended by use. An agent's refresh token is
// replaced on each use, lapses when unused, and stops working a fixed time after the sign-in.
export const LIFETIMES = {
  code: 5 * 60,
  codeAttempts: 3,
  session: 14 * 86_400,
  accessToken: 15 * 60,
  refreshIdle: 14 * 86_400,
  refreshAbsolute: 90 * 86_400,
}

const codeMail = (code: string) =>
  `Your sign-in code is\n\n${code}\n\nIt works for 5 minutes. Enter it only on the page where you asked for it. If you did not ask for it, ignore this email. Nobody can sign in without it.`

export type Background = (task: Promise<unknown>) => void

export const mcpResource = (env: AuthEnv) => `${env.PUBLIC_ORIGIN}/mcp`
export const issuer = (env: AuthEnv) => `${env.PUBLIC_ORIGIN}/api/auth`

type Adapter = {
  findOne<T>(query: { model: string; where: { field: string; value: string }[] }): Promise<T | null>
}

// Refresh tokens are stored as their SHA-256, base64url.
async function refuseOldGrant(adapter: Adapter, token: string): Promise<void> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))
  const stored = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
  const row = await adapter.findOne<{ authTime?: Date | string | null }>({
    model: "oauthRefreshToken",
    where: [{ field: "token", value: stored }],
  })
  if (!row) return
  const signedIn = new Date(row.authTime ?? 0).getTime()
  if (Date.now() - signedIn > LIFETIMES.refreshAbsolute * 1000) {
    throw new APIError("BAD_REQUEST", { error: "invalid_grant" })
  }
}

export function createAuth(env: AuthEnv, sender: EmailSender, background?: Background) {
  if (!env.BETTER_AUTH_SECRET || !env.OWNER_EMAIL || !env.PUBLIC_ORIGIN) {
    throw new Error("set PUBLIC_ORIGIN, BETTER_AUTH_SECRET and OWNER_EMAIL")
  }
  const allowedOnly = (user: { email?: unknown } | null | undefined) => {
    if (!mayUse(env, user)) throw new APIError("FORBIDDEN", { message: "Not allowed" })
  }
  return betterAuth({
    database: env.DB,
    baseURL: env.PUBLIC_ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.PUBLIC_ORIGIN],
    disabledPaths: ["/token"],
    emailAndPassword: { enabled: false },
    // Its messages and arguments can hold addresses and tokens: only the kind of error is kept.
    logger: {
      level: "error",
      log: (_level, _message, ...args) => {
        const cause = args.find((arg) => arg instanceof Error) ?? null
        console.error(logLine({ event: "error", where: "auth" }, cause))
      },
    },
    rateLimit: { enabled: true, storage: "database" },
    session: { expiresIn: LIFETIMES.session, disableSessionRefresh: true },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // Sending runs after the response, so it takes as long for every address.
      ...(background ? { backgroundTasks: { handler: background } } : {}),
    },
    databaseHooks: {
      user: { create: { before: async (user) => allowedOnly(user) } },
      session: {
        create: {
          before: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId)
            allowedOnly(user)
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // A session or grant from before OWNER_EMAIL changed gets nothing new.
        if (ctx.path === "/oauth2/authorize" || ctx.path === "/oauth2/consent") {
          if (ctx.path === "/oauth2/authorize") {
            checkAppGrant(env.PUBLIC_ORIGIN, ctx.query ?? {})
            // The app's consent is never remembered: a session already here is asked again. Only
            // for a browser arriving: giving consent runs authorize again, which must still find it.
            const app = appClientId(env.PUBLIC_ORIGIN)
            if (ctx.request?.method === "GET" && ctx.query?.client_id === app) {
              await ctx.context.adapter.deleteMany({
                model: "oauthConsent",
                where: [{ field: "clientId", value: app }],
              })
            }
          }
          const current = await getSessionFromCtx(ctx)
          if (current) allowedOnly(current.user)
          return
        }
        if (ctx.path === "/oauth2/token" && ctx.body?.grant_type === "refresh_token") {
          await refuseOldGrant(ctx.context.adapter, String(ctx.body.refresh_token ?? ""))
          return
        }
        if (ctx.path !== "/email-otp/send-verification-otp") return
        const email = String(ctx.body?.email ?? "").toLowerCase()
        if (!mayUse(env, { email })) return
        if (await ctx.context.internalAdapter.findUserByEmail(email)) return
        await ctx.context.internalAdapter.createUser(
          { email, name: "Owner", emailVerified: false },
          ctx,
        )
      }),
    },
    plugins: [
      emailOTP({
        disableSignUp: true,
        storeOTP: "hashed",
        expiresIn: LIFETIMES.code,
        allowedAttempts: LIFETIMES.codeAttempts,
        sendVerificationOTP: async ({ email, otp }) => {
          if (!mayUse(env, { email })) return
          await sender.send({
            to: email,
            subject: "Your Threadwrangler sign-in code",
            text: codeMail(otp),
          })
        },
      }),
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: "/login",
        consentPage: "/consent",
        resource: mcpResource(env),
        scopes: ["hub", APP_SCOPE, "offline_access"],
        resources: [
          {
            identifier: appResource(env.PUBLIC_ORIGIN),
            allowedScopes: [APP_SCOPE, "offline_access"],
          },
        ],
        // Linked to every client; `checkAppGrant` is what keeps it to the app's.
        clientRegistrationDefaultResources: [appResource(env.PUBLIC_ORIGIN)],
        clientRegistrationDefaultScopes: ["hub", "offline_access"],
        clientRegistrationAllowedScopes: [APP_SCOPE],
        allowDynamicClientRegistration: false,
        accessTokenExpiresIn: LIFETIMES.accessToken,
        refreshTokenExpiresIn: LIFETIMES.refreshIdle,
        refreshTokenReuseInterval: 30,
        // Runs on every token issue, for a code and for a refresh, before anything is stored.
        customTokenResponseFields: ({ user }) => {
          allowedOnly(user)
          return {}
        },
      }),
      cimd({
        metadataProfile: "mcp-2026-07-28",
        isMetadataDocumentUrlAllowed: (url) => isAllowedClient(env.PUBLIC_ORIGIN, url),
        fetchClientMetadataResource: clientMetadataFetch(env.PUBLIC_ORIGIN),
      }),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
