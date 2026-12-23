// Prints the D1 schema Better Auth needs for this configuration. `pnpm migration` writes it.
import { Database } from "bun:sqlite"
import { getMigrations } from "better-auth/db/migration"
import { createAuth } from "../src/auth/auth.ts"

const auth = createAuth(
  {
    DB: new Database(":memory:") as never,
    PUBLIC_ORIGIN: "https://hub.example.com",
    BETTER_AUTH_SECRET: "schema-generation-only-0123456789abcdef",
    OWNER_EMAIL: "owner@example.com",
  },
  { send: async () => {} },
)
const { compileMigrations } = await getMigrations(auth.options)
console.log(await compileMigrations())
