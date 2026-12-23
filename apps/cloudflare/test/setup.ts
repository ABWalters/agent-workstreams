import { applyD1Migrations } from "cloudflare:test"
import { env } from "cloudflare:workers"

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)

// Cloudflare's answer about a Turnstile token, without the network: "human" passes.
const real = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  if (!url.startsWith("https://challenges.cloudflare.com/")) return real(input, init)
  const token = new URLSearchParams(init?.body as URLSearchParams).get("response")
  return Response.json({
    success: token !== "bot",
    hostname: token === "elsewhere" ? "evil.example" : "hub.example.com",
    action: token === "other-form" ? "login" : "send-code",
  })
}
