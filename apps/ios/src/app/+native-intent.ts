// threadwrangler://thread/<id> (or <server id>/<id>) opens that thread; any other link opens Home.
import { threadFromLink } from "../logic/links.ts"

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const link = threadFromLink(path)
  if (link) return `/thread/${link.id}${link.server ? `?from=${link.server}` : ""}`
  return path.startsWith("threadwrangler:") ? "/" : path
}
