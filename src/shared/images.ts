// Pictures the user attaches to a reply, comment, answer or new request. They are hub assets named by
// content hash. The viewer shrinks and re-encodes each one to JPEG first (ui/attachments.ts), so
// the hub only ever stores these raster types, and the names it accepts are exactly these.
export const MAX_IMAGES = 4
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_NAME = /^[a-f0-9]{12}\.(png|jpe?g|gif|webp)$/

// The `images` of one item: a list of up to MAX_IMAGES asset names. Throws a readable message.
export function imageList(raw: unknown): string[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw) || !raw.every((n) => typeof n === "string" && IMAGE_NAME.test(n))) {
    throw new Error("images must be a list of stored picture names")
  }
  if (raw.length > MAX_IMAGES) throw new Error(`at most ${MAX_IMAGES} images per item`)
  return [...new Set(raw as string[])]
}

// The tail of a wake line that tells the agent a picture came with the item.
export function imagesNote(names: string[]): string {
  if (names.length === 0) return ""
  return ` [${names.length === 1 ? "1 image" : `${names.length} images`}: ${names.join(", ")}]`
}
