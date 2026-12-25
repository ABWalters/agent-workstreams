// What the pages call whoever asks. Names come from this list, never from what a client says.
const NAMES: Record<string, string> = {
  "https://claude.ai/oauth/claude-code-client-metadata": "Claude Code",
  "https://claude.ai/oauth/mcp-oauth-client-metadata": "Claude",
  "https://chatgpt.com/oauth/codex/client.json": "Codex",
  "https://opencode.ai/oauth/opencode/client.json": "OpenCode",
}

export type Asking = { app: boolean; name: string; identifiedBy: string; returnsTo: string }

const host = (value: string) => {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

function returnsTo(redirect: string): string {
  const url = host(redirect)
  if (!url) return "an unknown address"
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    return "a program on this computer (localhost)"
  }
  return url.protocol === "https:" ? url.hostname : "an app on this device"
}

export function asking(query: URLSearchParams, appClient: string): Asking {
  const id = query.get("client_id") ?? ""
  const app = id === appClient
  return {
    app,
    name: app ? "the Threadwrangler app" : (NAMES[id] ?? "this program"),
    identifiedBy: app ? "this server" : (host(id)?.hostname ?? "nobody"),
    returnsTo: returnsTo(query.get("redirect_uri") ?? ""),
  }
}
