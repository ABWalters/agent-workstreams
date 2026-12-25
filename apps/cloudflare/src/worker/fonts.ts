// The two faces of the sign-in pages, bundled into the Worker.
import sans from "../../../../design/fonts/hanken-grotesk-latin-wght-normal.woff2"
import serif from "../../../../design/fonts/newsreader-latin-opsz-normal.woff2"

export const font = (path: string) =>
  new Response(path.endsWith("serif.woff2") ? serif : sans, {
    headers: { "content-type": "font/woff2", "cache-control": "public, max-age=604800" },
  })
