// The chat card: one MCP App view (`card.html`) that says a workstream is waiting for the user, or
// has finished, and links to its page. There is nothing to answer in chat. Hosts choose views from
// the tool declaration, so every call of a tool that carries it gets the view; the result says what
// to show in `_meta`, which the model never sees, and without it the view is zero height.
import { readFileSync } from "node:fs"
import type { Workstream } from "@status-hub/contract"
import { type Mix, mixFor } from "@status-hub/core"
import type { Hub } from "../hub/hub.ts"

export const CARD_URI = "ui://status-hub/card"
export const CARD_MIME = "text/html;profile=mcp-app"
export const CARD_META = "status-hub/card"
export const CARD_UI = { ui: { resourceUri: CARD_URI } }

type Card = { title: string; url: string; mix: Mix }

export type ChatCard = Card &
  (
    | {
        kind: "waiting"
        questions: number
        actions: number
        messages: number
        // The first open item in words, then each open item's kind in page order.
        first: string
        kinds: ("q" | "t" | "m")[]
        newBlocks: number
      }
    | { kind: "finished"; summary: string; createdAt: string; finishedAt: string }
  )

// The view must be one self-contained document, so its two typefaces travel inside it.
const FONTS = {
  __SERIF__: "newsreader-latin-opsz-normal",
  __SANS__: "hanken-grotesk-latin-wght-normal",
}

export const readCardView = () =>
  Object.entries(FONTS).reduce(
    (html, [slot, file]) => {
      const font = new URL(`../../design/fonts/${file}.woff2`, import.meta.url)
      return html.replace(slot, readFileSync(font).toString("base64"))
    },
    readFileSync(new URL("./card.html", import.meta.url), "utf8"),
  )

export function finishedCard(workstream: Workstream, url: string): ChatCard {
  const { id, title, summary, createdAt, updatedAt } = workstream
  const mix = mixFor(id)
  return { kind: "finished", title, url, mix, summary, createdAt, finishedAt: updatedAt }
}

export function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] }
}

export function cardResult(card: ChatCard | null, text: string) {
  return { ...textResult(text), ...(card ? { _meta: { [CARD_META]: card } } : {}) }
}

// Runs a write and says what it left new for the user: a card with everything now waiting, or
// nothing when the write added no question or action (or reworded none).
export function watchNeeds<T>(hub: Hub, workstream: string, url: string, write: () => T) {
  const before = new Set(hub.waiting(workstream).map((w) => w.key))
  const saved = write()
  const now = hub.waiting(workstream)
  if (now.every((w) => before.has(w.key))) return { saved, card: null }
  const actions = now.filter((w) => w.action).length
  const messages = now.filter((w) => w.message).length
  const card: ChatCard = {
    kind: "waiting",
    title: hub.get(workstream).title,
    url,
    mix: mixFor(workstream),
    questions: now.length - actions - messages,
    actions,
    messages,
    first: now[0]?.text ?? "",
    kinds: now.map((w) => (w.message ? "m" : w.action ? "t" : "q")),
    newBlocks: hub.newBlocks(workstream),
  }
  return { saved, card }
}
