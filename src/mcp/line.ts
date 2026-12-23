// The chat line: one MCP App view (`line.html`) that says a workstream is waiting for the user, or
// has finished, and links to its page. There is nothing to answer in chat. Hosts choose views from
// the tool declaration, so every call of a tool that carries it gets the view; the result says what
// to show in `_meta`, which the model never sees, and without it the view is zero height.
import { readFileSync } from "node:fs"
import type { Hub } from "../hub/hub.ts"

export const LINE_URI = "ui://status-hub/card"
export const LINE_MIME = "text/html;profile=mcp-app"
export const LINE_META = "status-hub/line"
export const LINE_UI = { ui: { resourceUri: LINE_URI } }

export type Line =
  | { kind: "waiting"; title: string; questions: number; actions: number; url: string }
  | { kind: "finished"; title: string; url: string }

export const readLineView = () => readFileSync(new URL("./line.html", import.meta.url), "utf8")

export function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] }
}

export function lineResult(line: Line | null, text: string) {
  return { ...textResult(text), ...(line ? { _meta: { [LINE_META]: line } } : {}) }
}

// Runs a write and says what it left new for the user: a line with everything now waiting, or
// nothing when the write added no question or action (or reworded none).
export function watchNeeds<T>(hub: Hub, workstream: string, url: string, write: () => T) {
  const before = new Set(hub.waiting(workstream).map((w) => w.key))
  const saved = write()
  const now = hub.waiting(workstream)
  if (now.every((w) => before.has(w.key))) return { saved, line: null }
  const actions = now.filter((w) => w.action).length
  const { title } = hub.get(workstream)
  const line: Line = { kind: "waiting", title, questions: now.length - actions, actions, url }
  return { saved, line }
}
