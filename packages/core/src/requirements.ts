// What a client needs to draw a "requirements" node: its rules and scenarios, whether it is long
// enough to fold, and what a folded scenario says.
import type { TreeNode } from "@threadwrangler/contract"
import type { Section } from "./sections.ts"

// From this many rules on, scenarios start folded to their name and outcome.
export const FOLD_RULES = 3

export type Scenario = {
  node: TreeNode
  title: TreeNode
  steps: TreeNode[]
  // Names the fold, the same while the titles are.
  key: string
  // The first Then, in plain words.
  outcome: string
  // Shown with its changes marked: it opens, so they are seen.
  changed: boolean
}
export type Rule = { node: TreeNode; title: TreeNode; note?: TreeNode; scenarios: Scenario[] }

const textOf = (node: TreeNode): string => {
  if (node.type === "del") return ""
  return typeof node.value === "string" ? node.value : (node.children ?? []).map(textOf).join("")
}
const marked = (node: TreeNode): boolean =>
  node.type === "ins" || node.type === "del" || !!node.was || !!node.children?.some(marked)
const removed = (node: TreeNode): boolean =>
  node.type === "del" || (!!node.children?.length && node.children.every(removed))
const ofType = (node: TreeNode, type: string) =>
  (node.children ?? []).filter((c) => c.type === type)
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

export function requirementsOf(tree: TreeNode) {
  const seen = new Map<string, number>()
  const rules: Rule[] = ofType(tree, "reqRule").map((node) => {
    const title = ofType(node, "reqRuleTitle")[0] as TreeNode
    const note = ofType(node, "reqNote")[0]
    const scenarios = ofType(node, "reqScenario").map((s): Scenario => {
      const head = ofType(s, "reqScenarioTitle")[0] as TreeNode
      const steps = ofType(s, "reqStep")
      const name = `req:${textOf(title)}:${textOf(head)}`
      const n = (seen.get(name) ?? 0) + 1
      seen.set(name, n)
      const then = steps.find((step) => step.kw === "Then" && !removed(step))
      const outcome = then ? textOf(then).trim() : ""
      return {
        node: s,
        title: head,
        steps,
        key: `${name}:${n}`,
        outcome: outcome.charAt(0).toUpperCase() + outcome.slice(1),
        changed: marked(s),
      }
    })
    return { node, title, ...(note ? { note } : {}), scenarios }
  })
  const kept = rules.filter((r) => !removed(r.node))
  const scenarios = kept.flatMap((r) => r.scenarios).filter((s) => !removed(s.node))
  return {
    rules,
    long: kept.length >= FOLD_RULES,
    summary: `${count(kept.length, "rule")}, ${count(scenarios.length, "scenario")}`,
  }
}

// Whether a step starts a new group: a Given, When or Then after the first line.
export const startsGroup = (step: TreeNode, i: number) =>
  i > 0 && step.kw !== "And" && step.kw !== "But"

// A scenario as a section, to count the comments and pending ones inside it (see sectionState).
export const scenarioSection = (s: Scenario): Section => ({
  key: s.key,
  level: 4,
  title: textOf(s.title),
  body: [s.node],
  hashes: [],
  foldable: false,
})
