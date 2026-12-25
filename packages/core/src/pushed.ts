// A tapped push carries only a reference; the server that sent it turns it into a thread. A push
// that names no server this app knows is asked of each.
import { isThreadId } from "@threadwrangler/contract"

export type PushServer = { origin: string; id?: string | undefined }

export async function findPushed(
  servers: PushServer[],
  push: { ref: string; server?: string | undefined },
  // The address `url` ends at, redirects followed. Rejects when it cannot be reached.
  follow: (url: string) => Promise<string>,
): Promise<{ server: string; id: string } | null> {
  const sender = push.server ? servers.filter((s) => s.id === push.server) : []
  const found = await Promise.all(
    (sender.length > 0 ? sender : servers).map(async ({ origin }) => {
      try {
        const url = await follow(`${origin}/p/${push.ref}`)
        const id = /\/thread\/([^/?#]+)$/.exec(url)?.[1]
        return id && isThreadId(id) ? { server: origin, id } : null
      } catch {
        return null
      }
    }),
  )
  return found.find((f) => f !== null) ?? null
}
