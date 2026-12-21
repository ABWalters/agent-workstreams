import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"
import solid from "vite-plugin-solid"

// Two builds. The viewer is a normal multi-file site served by the hub. Each chat card is one
// self-contained HTML file, since an MCP UI resource has no other way to load assets.
export default defineConfig(({ mode }) => {
  const card = mode === "card"
  return {
    plugins: [solid(), tailwindcss(), ...(card ? [viteSingleFile()] : [])],
    // Manifest, service worker and icons belong to the viewer; a card is one file.
    publicDir: card ? false : "public",
    build: {
      outDir: card ? "dist/card" : "dist/viewer",
      emptyOutDir: true,
      rollupOptions: { input: card ? "card.html" : "index.html" },
    },
  }
})
