// Where the hub serves what it stored for a thread: a page's pictures.
export const assetUrl = (thread: string) => (name: string) =>
  `/api/threads/${encodeURIComponent(thread)}/assets/${name}`
