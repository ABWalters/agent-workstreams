import { expect, test } from "vitest"
import { browser, ORIGIN, post } from "./support.ts"

test("an agent without a token is pointed at the discovery documents", async () => {
  const go = browser()
  const refused = await go("/mcp", post({ jsonrpc: "2.0", id: 1, method: "tools/list" }))
  expect(refused.status).toBe(401)
  const challenge = refused.headers.get("www-authenticate") ?? ""
  const pointer = /resource_metadata="([^"]+)"/.exec(challenge)?.[1] ?? ""
  expect(await (await go(pointer)).json()).toMatchObject({
    resource: `${ORIGIN}/mcp`,
    authorization_servers: [`${ORIGIN}/api/auth`],
  })

  const server = (await (
    await go("/.well-known/oauth-authorization-server/api/auth")
  ).json()) as Record<string, unknown>
  expect(server.client_id_metadata_document_supported).toBe(true)
  expect(server.registration_endpoint).toBeUndefined()
})

test("registration and other plugin routes do not exist", async () => {
  const go = browser()
  for (const path of ["oauth2/register", "oauth2/create-client", "sign-up/email", "token"]) {
    expect((await go(`/api/auth/${path}`, post({}))).status).toBe(404)
  }
})
