// Hub addresses a client loads by itself, as image sources: views never name a route.
export const uploadUrl = (origin: string, name: string) =>
  `${origin}/api/uploads/${encodeURIComponent(name)}`

export const assetsUrl = (origin: string, thread: string) =>
  `${origin}/api/threads/${encodeURIComponent(thread)}/assets`
