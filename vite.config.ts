import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

// The viewer is a normal multi-file site served by the hub.
export default defineConfig({
  plugins: [solid(), tailwindcss()],
  build: { outDir: "dist/viewer", emptyOutDir: true },
})
