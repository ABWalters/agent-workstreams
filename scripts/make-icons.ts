// Renders the app icons from scripts/icon-orbit.svg (the "Orbit" mark: the grain orb with one stream
// circling it) to PNG with headless Chromium. Run `bun scripts/make-icons.ts` after changing the
// SVG; the PNGs in public/icons are committed, so a normal build needs neither this script nor
// Chromium. The SVG is a full-bleed opaque square: iOS rounds the corners, and the artwork stays
// inside the 80% safe circle, so the one source serves the "any" and the maskable icons.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"

const root = join(import.meta.dir, "..")
const out = join(root, "public", "icons")
const source = readFileSync(join(import.meta.dir, "icon-orbit.svg"), "utf8")

const ICONS = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
  // The native app (apps/ios). iOS wants an opaque 1024 px square.
  { file: "../../apps/ios/assets/icon.png", size: 1024 },
]

mkdirSync(out, { recursive: true })
mkdirSync(join(root, "apps", "ios", "assets"), { recursive: true })
const scratch = process.env.ICON_SCRATCH ?? join(root, "node_modules", ".cache", "icons")
mkdirSync(scratch, { recursive: true })
const chromium = process.env.CHROMIUM ?? "chromium"
for (const { file, size } of ICONS) {
  const svg = source.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)
  const page = join(scratch, `${basename(file)}.html`)
  writeFileSync(page, `<!doctype html><style>html,body{margin:0}</style>${svg}`)
  const run = Bun.spawnSync([
    chromium,
    "--headless",
    "--no-sandbox",
    "--hide-scrollbars",
    `--screenshot=${join(out, file)}`,
    `--window-size=${size},${size}`,
    `file://${page}`,
  ])
  if (run.exitCode !== 0) throw new Error(`${file}: ${run.stderr.toString()}`)
}
