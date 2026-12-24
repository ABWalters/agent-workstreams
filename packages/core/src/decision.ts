// A <Decision>: a settled question, read from its node's attributes and text.
import { attrOf, type TreeNode } from "@threadwrangler/contract"

export type DecisionState = "agent" | "acted" | "superseded"

export type DecisionProps = {
  question: string
  by: string
  at: string
  reason?: string
  actedOn?: string
  supersededBy?: string
}

export function decisionState(d: DecisionProps): DecisionState {
  if (d.supersededBy) return "superseded"
  return d.actedOn ? "acted" : "agent"
}

export function textOf(node: TreeNode): string {
  if (node.type === "text") return String(node.value ?? "")
  return (node.children ?? []).map(textOf).join("")
}

export function decisionOf(node: TreeNode): DecisionProps & { answer: string } {
  const reason = attrOf(node, "reason")
  const actedOn = attrOf(node, "actedOn")
  const supersededBy = attrOf(node, "supersededBy")
  return {
    question: attrOf(node, "question") ?? "",
    by: attrOf(node, "by") ?? "",
    at: attrOf(node, "at") ?? "",
    ...(reason !== undefined ? { reason } : {}),
    ...(actedOn !== undefined ? { actedOn } : {}),
    ...(supersededBy !== undefined ? { supersededBy } : {}),
    answer: textOf(node),
  }
}

// The Decisions of a <Decisions> list. Consecutive Decision lines parse inside a paragraph, so this
// looks one level in.
export const decisionsOf = (node: TreeNode) =>
  (node.children ?? [])
    .flatMap((c) => (c.type === "paragraph" ? (c.children ?? []) : [c]))
    .filter((c) => c.name === "Decision")
    .map(decisionOf)
