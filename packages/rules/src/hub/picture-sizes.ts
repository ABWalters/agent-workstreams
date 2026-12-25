// The sizes of the stored pictures a page shows, so a client can reserve their space before they
// load. Read from the files when asked, so pictures stored earlier are covered too.
import type { PictureSizes } from "@threadwrangler/contract"
import { svgSize } from "@threadwrangler/core"
import { rasterSize } from "@threadwrangler/pages/picture-size"

const NAMED = /[a-f0-9]{12}\.(?:png|jpe?g|gif|webp|svg)/g

// An asset is named by its content, so a size once read holds for good.
const known = new Map<string, PictureSizes[string]>()

export function pictureSizes(
  tree: unknown,
  read: (name: string) => Uint8Array | undefined,
): PictureSizes {
  const sizes: PictureSizes = {}
  for (const name of new Set(JSON.stringify(tree).match(NAMED))) {
    let size = known.get(name)
    if (!size) {
      const bytes = read(name)
      if (!bytes) continue
      const found = name.endsWith(".svg")
        ? svgSize(new TextDecoder().decode(bytes))
        : rasterSize(bytes)
      if (!found) continue
      size = found
      known.set(name, size)
    }
    sizes[name] = size
  }
  return sizes
}

// What a picture is served with: its bytes never change under its name. `private`, since reading it
// takes the owner's sign-in.
export const PICTURE_CACHE = "private, max-age=31536000, immutable"
