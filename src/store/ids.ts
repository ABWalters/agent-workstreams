// Sortable ids: a base-36 timestamp then a counter, so later events sort after earlier ones and a
// response cursor is just the last id seen.
let counter = 0

export function eventId(now: Date = new Date()): string {
  counter = (counter + 1) % 46656
  return now.getTime().toString(36).padStart(9, "0") + counter.toString(36).padStart(3, "0")
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/
const BLOCK = /^[a-z0-9][a-z0-9-]{0,63}$/

export const isWorkstreamId = (id: string) => SLUG.test(id)
export const isBlockId = (id: string) => BLOCK.test(id)

export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "")
  return slug || "workstream"
}
