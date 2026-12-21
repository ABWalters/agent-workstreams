// Under bun, `.tsx` is compiled for React-style JSX, not Solid's. This preload compiles the panel's
// components the way the build does (babel-preset-solid, DOM output), so a component's buttons and
// handlers can be tested in happy-dom. Used by `*.test.tsx`; the model tests never touch it.

import { transformAsync } from "@babel/core"
import typescript from "@babel/preset-typescript"
import solid from "babel-preset-solid"
import { plugin } from "bun"

plugin({
  name: "solid-jsx",
  setup(build) {
    // The plugin's own components only; nothing under node_modules is `.tsx` source.
    build.onLoad({ filter: /^(?!.*node_modules).*\.tsx$/ }, async ({ path }) => {
      const source = await Bun.file(path).text()
      const out = await transformAsync(source, {
        filename: path,
        babelrc: false,
        configFile: false,
        parserOpts: { plugins: ["jsx", "typescript"] },
        presets: [[solid, { generate: "dom", hydratable: false }], typescript],
      })
      return { contents: out?.code ?? "", loader: "js" }
    })
  },
})
