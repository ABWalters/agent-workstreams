// Better Auth on D1: one-time codes by email for one allowlisted address, and the OAuth server
// that MCP clients sign in with. Sign-up is off; the only user row is the owner's, made when the
// owner first asks for a code.
import { cimd } from "@better-auth/cimd"
import { mcp } from "@better-auth/mcp"
import { betterAuth } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { emailOTP, jwt } from "better-auth/plugins"
import { CLIENT_METADATA_URLS, clientMetadataFetch } from "./clients.ts"
import type { EmailSender } from "./email.ts"

export type AuthEnv = {
  DB: D1Database
  // The address people and agents reach the hub at, without a trailing slash.
  PUBLIC_ORIGIN: string
  BETTER_AUTH_SECRET: string
  // The only address that may sign in. A secret: never in a file that is committed.
  OWNER_EMAIL: string
}

export type Background = (task: Promise<unknown>) => void

export function isOwnerEmail(env: AuthEnv, email: string | undefined): boolean {
  const owner = env.OWNER_EMAIL?.trim().toLowerCase()
  return !!owner && email?.trim().toLowerCase() === owner
}

export const mcpResource = (env: AuthEnv) => `${env.PUBLIC_ORIGIN}/mcp`
export const issuer = (env: AuthEnv) => `${env.PUBLIC_ORIGIN}/api/auth`

export function createAuth(env: AuthEnv, sender: EmailSender, background?: Background) {
  if (!env.BETTER_AUTH_SECRET || !env.OWNER_EMAIL || !env.PUBLIC_ORIGIN) {
    throw new Error("set PUBLIC_ORIGIN, BETTER_AUTH_SECRET and OWNER_EMAIL")
  }
  const ownerOnly = (email: string | undefined) => {
    if (!isOwnerEmail(env, email)) throw new APIError("FORBIDDEN", { message: "Not allowed" })
  }
  return betterAuth({
    database: env.DB,
    baseURL: env.PUBLIC_ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.PUBLIC_ORIGIN],
    disabledPaths: ["/token"],
    emailAndPassword: { enabled: false },
    logger: { level: "error" },
    rateLimit: { enabled: true, storage: "database" },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // Sending runs after the response, so it takes as long for every address.
      ...(background ? { backgroundTasks: { handler: background } } : {}),
    },
    databaseHooks: {
      user: { create: { before: async (user) => ownerOnly(user.email) } },
      session: {
        create: {
          before: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId)
            ownerOnly(user?.email)
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/email-otp/send-verification-otp") return
        const email = String(ctx.body?.email ?? "").toLowerCase()
        if (!isOwnerEmail(env, email)) return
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
        sendVerificationOTP: async ({ email, otp }) => {
          if (!isOwnerEmail(env, email)) return
          await sender.send({ to: email, subject: "Your sign-in code", text: `Code: ${otp}` })
        },
      }),
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: "/login",
        consentPage: "/consent",
        resource: mcpResource(env),
        scopes: ["hub", "offline_access"],
        allowDynamicClientRegistration: false,
      }),
      cimd({
        metadataProfile: "mcp-2026-07-28",
        isMetadataDocumentUrlAllowed: (url) => CLIENT_METADATA_URLS.has(url),
        fetchClientMetadataResource: clientMetadataFetch,
      }),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
