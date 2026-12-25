// Links from outside: threadwrangler://thread/<id> and nothing else; Expo Go's own links open Home.
import { threadFromLink } from "../logic/links.ts"

export function redirectSystemPath({ path }: { path: string }) {
  if (!path.startsWith("threadwrangler:")) return "/"
  const id = threadFromLink(path)
  return id ? `/thread/${id}` : "/"
}
