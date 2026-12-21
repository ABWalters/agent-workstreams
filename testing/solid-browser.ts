// Under bun, `solid-js` resolves to its server build, where effects never run. The panel runs the browser build, so
// reactive wiring is tested against that one: the preload (see bunfig.toml) swaps it in for every import.
import { mock } from "bun:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const root = require.resolve("solid-js/package.json").replace(/package\.json$/, "")
const solid = await import(`${root}dist/solid.js`)
const store = await import(`${root}store/dist/store.js`)
const web = await import(`${root}web/dist/web.js`)

mock.module("solid-js", () => solid)
mock.module("solid-js/store", () => store)

// Solid delegates events to the document that was current when a component module first loaded.
// Test files each build their own happy-dom window, so a later file's clicks would go unheard by a
// module another file loaded first. `render` therefore delegates every event name seen so far on
// the document it renders into.
const delegated = new Set<string>()
const delegateEvents = (names: string[], doc?: Document) => {
  names.forEach((n) => {
    delegated.add(n)
  })
  web.delegateEvents(names, doc)
}
const render = (code: () => unknown, el: Element, ...rest: unknown[]) => {
  web.delegateEvents([...delegated], el.ownerDocument)
  return (web.render as (...a: unknown[]) => () => void)(code, el, ...rest)
}
mock.module("solid-js/web", () => ({ ...web, delegateEvents, render }))
