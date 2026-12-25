// Requirements: a ```gherkin fence, read as Rule / Scenario / Given When Then and stored as tree
// nodes the viewers set as type. The text of each line stays Markdown-like: *stars* make a word
// bold and `backticks` make code.
import type { TreeNode } from "@threadwrangler/contract"

export class RequirementsError extends Error {
  // `line` counts from the first line of the source (1-based).
  constructor(
    readonly line: number,
    message: string,
  ) {
    super(message)
  }
}

const KEYWORD = /^(Rule|Scenario|Given|When|Then|And|But)(?::|\s|$)\s*(.*)$/
// Gherkin that this block leaves out, with what to write instead.
const UNSUPPORTED: [RegExp, string][] = [
  [/^Feature:/, "no Feature: line; the page's title and Markdown say what this is about"],
  [/^Background:/, "no Background:; repeat the Given in each scenario"],
  [/^(Scenario (Outline|Template)|Examples|Scenarios):/, "no outlines; write each Scenario out"],
  [/^Example:/, "write Scenario:, not Example:"],
  [/^\|/, "no tables inside; put a Markdown table outside the fence"],
  [/^("""|```)/, "no doc strings; say it in the step"],
  [/^@/, "no tags"],
]
const MARKS = /(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|`[^`]+`)/

function inline(text: string): TreeNode[] {
  return text.split(MARKS).flatMap((part, i): TreeNode[] => {
    if (!part) return []
    if (i % 2 === 0) return [{ type: "text", value: part }]
    if (part.startsWith("`")) return [{ type: "inlineCode", value: part.slice(1, -1) }]
    const stars = part.startsWith("**") ? 2 : 1
    return [{ type: "strong", children: [{ type: "text", value: part.slice(stars, -stars) }] }]
  })
}

type Scenario = { node: TreeNode; line: number; kws: string[] }
type Rule = { node: TreeNode; line: number; note: string[]; scenarios: Scenario[] }

function close(rule: Rule) {
  if (!rule.scenarios.length) {
    throw new RequirementsError(rule.line, "a Rule needs at least one Scenario:")
  }
  for (const s of rule.scenarios) {
    if (!s.kws.includes("Then")) {
      throw new RequirementsError(s.line, "a Scenario needs a Then step: what happens")
    }
  }
  const [title, ...rest] = rule.node.children as TreeNode[]
  const note = rule.note.length ? [{ type: "reqNote", children: inline(rule.note.join(" ")) }] : []
  rule.node.children = [title as TreeNode, ...note, ...rest]
}

export function parseRequirements(source: string): TreeNode {
  const root: TreeNode = { type: "requirements", children: [] }
  let rule: Rule | undefined
  let scenario: Scenario | undefined
  for (const [i, raw] of source.split("\n").entries()) {
    const line = raw.trim()
    const no = i + 1
    const fail: (message: string) => never = (message) => {
      throw new RequirementsError(no, message)
    }
    if (!line || line.startsWith("#")) continue
    for (const [pattern, message] of UNSUPPORTED) if (pattern.test(line)) fail(message)
    const match = KEYWORD.exec(line)
    const kw = match?.[1]
    const text = match?.[2]?.trim() ?? ""
    // Other lines under a Rule, before its first Scenario, are its note. A step there is a mistake.
    const heading = kw === "Rule" || kw === "Scenario"
    if (rule && !scenario && !heading && !(match && /^(Given|When|Then)$/.test(kw ?? ""))) {
      rule.note.push(line)
      continue
    }
    if (!match || (heading && !line.startsWith(`${kw}:`))) {
      fail(`"${line.slice(0, 60)}" must start with Rule:, Scenario:, Given, When, Then, And or But`)
    }
    if (!text) fail(`${kw} needs text after it`)
    if (kw === "Rule") {
      if (rule) close(rule)
      const node = { type: "reqRule", children: [{ type: "reqRuleTitle", children: inline(text) }] }
      rule = { node, line: no, note: [], scenarios: [] }
      scenario = undefined
      root.children?.push(node)
    } else if (kw === "Scenario") {
      if (!rule) fail("start with a Rule: line; every Scenario sits under a Rule")
      const title = { type: "reqScenarioTitle", children: inline(text) }
      scenario = { node: { type: "reqScenario", children: [title] }, line: no, kws: [] }
      rule.scenarios.push(scenario)
      rule.node.children?.push(scenario.node)
    } else {
      if (!scenario) fail(`${kw} must follow a Scenario: line`)
      if ((kw === "And" || kw === "But") && !scenario.kws.length) {
        fail(`${kw} continues a step; start with Given, When or Then`)
      }
      scenario.kws.push(kw as string)
      scenario.node.children?.push({ type: "reqStep", kw, children: inline(text) })
    }
  }
  if (!rule) throw new RequirementsError(1, "a gherkin fence needs at least one Rule:")
  close(rule)
  return root
}
