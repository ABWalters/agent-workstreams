// Chat cards: each card is one MCP UI resource (`ui://status-hub/card`, a single self-contained
// bundle). A tool result names it in `_meta.ui.resourceUri` and carries the data to draw in
// `structuredContent`; the card renders it and answers through the app-only `respond_from_card`.
import type { CardData } from "@status-hub/contract"

export const CARD_URI = "ui://status-hub/card"
export const CARD_MIME = "text/html;profile=mcp-app"

export function cardResult(data: CardData, text: string) {
  return {
    content: [{ type: "text" as const, text }],
    structuredContent: data as unknown as Record<string, unknown>,
    _meta: { ui: { resourceUri: CARD_URI } },
  }
}

export function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] }
}
