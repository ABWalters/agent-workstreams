// The MCP clients that may sign in, by their Client ID Metadata Document. Workers cannot pin DNS
// for an arbitrary fetch, so only these exact addresses are ever requested. Adding a client is a
// reviewed change here. Dynamic client registration is off.
import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider"
import { appClientDocument, appClientId } from "./app-client.ts"

export const CLIENT_METADATA_URLS: ReadonlySet<string> = new Set([
  "https://claude.ai/oauth/claude-code-client-metadata",
  "https://claude.ai/oauth/mcp-oauth-client-metadata",
  "https://chatgpt.com/oauth/codex/client.json",
  "https://opencode.ai/oauth/opencode/client.json",
])

export const isAllowedClient = (origin: string, url: string) =>
  url === appClientId(origin) || CLIENT_METADATA_URLS.has(url)

export const clientMetadataFetch =
  (origin: string): ClientMetadataResourceFetch =>
  async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url === appClientId(origin)) return Response.json(appClientDocument(origin))
    if (!CLIENT_METADATA_URLS.has(url)) throw new Error("client_metadata_not_allowed")
    // Workers reject redirect "error"; a 3xx is refused by the plugin, which wants 200.
    return fetch(url, { ...init, redirect: "manual" })
  }
