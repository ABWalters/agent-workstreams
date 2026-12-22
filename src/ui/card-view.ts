// What a chat card shows for one event from the host. Every tool result ends in a state the card
// can draw: a structured card when the server sent one, otherwise the result's own text, or the
// error message. The card never waits on a result it has already received.
import type { CardData } from "@status-hub/contract"

// The parts of a CallToolResult the card reads (MCP Apps `ui/notifications/tool-result`), and the
// cancellation notice (`ui/notifications/tool-cancelled`).
export type ToolResult = {
  content?: { type?: string; text?: string }[]
  structuredContent?: unknown
  isError?: boolean
}
export type HostEvent =
  | { type: "tool-result"; result: ToolResult }
  | { type: "tool-cancelled"; reason?: string }

export type CardState =
  | { view: "waiting" }
  | { view: "block"; data: Extract<CardData, { view: "block" }> }
  | { view: "notify"; data: Extract<CardData, { view: "notify" }> }
  | { view: "finished"; data: Extract<CardData, { view: "finished" }> }
  | { view: "text"; text: string }
  | { view: "error"; message: string }
  | { view: "cancelled"; reason: string }

export function cardStateFor(event: HostEvent): CardState {
  if (event.type === "tool-cancelled") {
    return { view: "cancelled", reason: event.reason || "The tool call was cancelled." }
  }
  const result = event.result
  const text = textOf(result)
  if (result.isError) return { view: "error", message: text || "The tool call failed." }
  const data = cardDataOf(result.structuredContent)
  if (data) return data
  return { view: "text", text: text || "Done." }
}

// Why a card answer was not recorded: the tool's error message, or null when it was recorded.
export function replyFailure(result: ToolResult): string | null {
  if (!result.isError) return null
  return textOf(result) || "The answer was not recorded."
}

// The text of a result, one line per text part.
function textOf(result: ToolResult): string {
  return (result.content ?? [])
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text as string)
    .join("\n")
    .trim()
}

// Structured card data, only when it has the fields its view draws. Anything else is not card
// data, so the text is shown instead.
function cardDataOf(value: unknown): CardState | null {
  if (!value || typeof value !== "object") return null
  const v = value as Record<string, unknown>
  if (!isRecord(v.workstream)) return null
  if (v.view === "block" && isRecord(v.block) && isRecord(v.turn)) {
    return { view: "block", data: v as Extract<CardData, { view: "block" }> }
  }
  if (v.view === "notify" && isRecord(v.notification)) {
    return { view: "notify", data: v as Extract<CardData, { view: "notify" }> }
  }
  if (v.view === "finished") {
    return { view: "finished", data: v as Extract<CardData, { view: "finished" }> }
  }
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
