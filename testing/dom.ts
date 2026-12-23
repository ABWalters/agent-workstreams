// A happy-dom window for component tests. The UI reads the browser's globals, so installDom puts
// this window's versions in their place and restore puts back whatever was there before (other test
// files install their own window).
import { Window } from "happy-dom"

const GLOBALS = [
  "window",
  "document",
  "HTMLElement",
  "Node",
  "localStorage",
  "sessionStorage",
  "HTMLHeadElement",
  "location",
  "history",
  "EventSource",
  "requestAnimationFrame",
] as const

export function installDom(url = "http://hub.test/") {
  const saved = Object.fromEntries(
    GLOBALS.map((key) => [key, (globalThis as Record<string, unknown>)[key]]),
  )
  const win = new Window({ url })
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    Node: win.Node,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    HTMLHeadElement: win.HTMLHeadElement,
    location: win.location,
    history: win.history,
    EventSource: undefined,
    requestAnimationFrame: win.requestAnimationFrame.bind(win),
  })
  return { win, restore: () => Object.assign(globalThis, saved) }
}
