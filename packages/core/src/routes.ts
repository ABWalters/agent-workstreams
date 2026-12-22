// Hub addresses a client loads by itself, as image sources: views never name a route.
export const uploadUrl = (origin: string, name: string) =>
  `${origin}/api/uploads/${encodeURIComponent(name)}`

export const assetsUrl = (origin: string, workstream: string) =>
  `${origin}/api/workstreams/${encodeURIComponent(workstream)}/assets`
