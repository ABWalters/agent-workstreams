// What only this page remembers of its sends, and the event that opens the fold.

// The stamp plays once, when a send's hold ends in this page. These sets live only in this page's
// memory, so a reload (or a later visit) shows the word plain.
const held = new Set<string>()
const stamped = new Set<string>()

// Records that a send was seen held here.
export function markHeld(id: string): void {
  held.add(id)
}

// True once for a send that was held in this page and has not been stamped yet.
export function takeStamp(ids: string[]): boolean {
  const id = ids.find((i) => held.has(i) && !stamped.has(i))
  if (!id) return false
  stamped.add(id)
  return true
}

// Event name for "show this block": the navigator dispatches it before it scrolls to a block, so a
// block under a closed fold opens the fold first. The page listens for it.
export const REVEAL = "threadwrangler:reveal"
