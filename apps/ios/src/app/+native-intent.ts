// Links from outside: workstreams://w/<id> and nothing else; Expo Go's own links open Home.
import { workstreamFromLink } from "../logic/links.ts"

export function redirectSystemPath({ path }: { path: string }) {
  if (!path.startsWith("workstreams:")) return "/"
  const id = workstreamFromLink(path)
  return id ? `/w/${id}` : "/"
}
