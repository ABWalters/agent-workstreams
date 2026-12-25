// The servers a client talks to, and how a thread is told apart between them.

export type SavedServer = {
  origin: string
  hosted: boolean
  // What the user calls it, on cards and in its notifications.
  name: string
  // The id the server gives itself, where it gives one: the same server at another address.
  id?: string
  // Whether this server may notify this device.
  push: boolean
}

export const NAME_MAX = 40

// The official server goes by name; your own show their address.
export const addressName = (origin: string, official: string | null) =>
  origin === official ? "Official server" : origin.replace(/^https:\/\//, "")

// Reads the saved list, also the one from before servers had names.
export function parseServers(text: string | null, official: string | null): SavedServer[] {
  let value: unknown
  try {
    value = JSON.parse(text ?? "[]")
  } catch {
    return []
  }
  if (!Array.isArray(value)) return []
  return value.flatMap((s): SavedServer[] => {
    if (typeof s?.origin !== "string" || typeof s.hosted !== "boolean") return []
    return [
      {
        origin: s.origin,
        hosted: s.hosted,
        name: typeof s.name === "string" && s.name ? s.name : addressName(s.origin, official),
        ...(typeof s.id === "string" ? { id: s.id } : {}),
        push: s.push !== false,
      },
    ]
  })
}

// Adds a server, keeping the others. One already there, by address or by its own id, is replaced
// where it stands.
export function addServer(list: SavedServer[], server: SavedServer): SavedServer[] {
  const same = (s: SavedServer) => s.origin === server.origin || (!!server.id && s.id === server.id)
  const at = list.findIndex(same)
  const rest = list.filter((s) => !same(s))
  return at < 0 ? [...rest, server] : [...rest.slice(0, at), server, ...rest.slice(at)]
}

export const changeServer = (
  list: SavedServer[],
  origin: string,
  patch: Partial<Pick<SavedServer, "name" | "id" | "push">>,
): SavedServer[] => list.map((s) => (s.origin === origin ? { ...s, ...patch } : s))

export const removeServer = (list: SavedServer[], origin: string) =>
  list.filter((s) => s.origin !== origin)

// Thread ids come from titles, so two servers can hold the same one. Neither part has a space.
export const threadKey = (server: string, id: string) => `${server} ${id}`

export function splitKey(key: string): { server: string; id: string } {
  const at = key.indexOf(" ")
  return at < 0 ? { server: "", id: key } : { server: key.slice(0, at), id: key.slice(at + 1) }
}

// The key of an entry that may say which server it is from.
export const entryKey = (entry: { server?: string; thread: { id: string } }) =>
  entry.server ? threadKey(entry.server, entry.thread.id) : entry.thread.id
