// Starts a turn in the session that owns a workstream, through the local OpenCode server. The
// server is found from its registration file (`Service.discover`), which also supplies the
// basic-auth password; OPENCODE_SERVER_URL / OPENCODE_SERVER_PASSWORD override it.
import { OpenCode } from "@opencode/client"
import { Service } from "@opencode/client/service"

export type WakeResult = { delivered: boolean; reason?: string }
export type Waker = (sessionID: string, text: string) => Promise<WakeResult>

export type OpenCodeClient = ReturnType<typeof OpenCode.make>

// The local OpenCode client, or undefined when no server is registered.
export async function openCodeClient(
  env: NodeJS.ProcessEnv = process.env,
): Promise<OpenCodeClient | undefined> {
  const endpoint = env.OPENCODE_SERVER_URL
    ? {
        url: env.OPENCODE_SERVER_URL,
        auth: env.OPENCODE_SERVER_PASSWORD
          ? {
              type: "basic" as const,
              username: "opencode",
              password: env.OPENCODE_SERVER_PASSWORD,
            }
          : undefined,
      }
    : await Service.discover()
  if (!endpoint) return undefined
  return OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) })
}

export function openCodeWaker(env: NodeJS.ProcessEnv = process.env): Waker {
  return async (sessionID, text) => {
    try {
      const client = await openCodeClient(env)
      if (!client) {
        return { delivered: false, reason: "no healthy local OpenCode server is registered" }
      }
      await client.session.prompt({
        sessionID,
        text,
        delivery: "queue",
        metadata: { source: "status-hub" },
      })
      return { delivered: true }
    } catch (error) {
      return { delivered: false, reason: (error as Error).message }
    }
  }
}
