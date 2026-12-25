// The text the MCP surface sends: the server instructions, the help topics and the tool descriptions.
// The words live in packages/guidance; this file only says what each placeholder stands for (the
// limits, the routing sentence, the topic names) and hands out a tool's description and parameters.
import { guide, helpNames, type ToolName, type Values } from "@threadwrangler/guidance"
import { LIMITS, MESSAGE_LIMITS, OUTDATED_REVISIONS } from "@threadwrangler/rules"
import { ANSWERS } from "./events.ts"

const LIMIT_VALUES: Values = Object.fromEntries(
  Object.entries(LIMITS).map(([name, n]) => [`limit.${name}`, n]),
)

// The values a placeholder can take. A placeholder missing from here fails when its text is read.
export function sharedValues(): Values {
  return {
    ...LIMIT_VALUES,
    "limit.revisions": OUTDATED_REVISIONS,
    "limit.messageSubject": MESSAGE_LIMITS.subject,
    "limit.messageBody": MESSAGE_LIMITS.body,
    routing: guide("hints/routing").section("Text"),
    peek: guide("hints/peek").section("Text"),
    topics: helpNames()
      .map((name) => name.slice("help/".length))
      .join(", "),
    listenSteps: guide("hints/listen-steps").section("Text", { event: ANSWERS }),
  }
}

export const INSTRUCTIONS = guide("instructions/server").section("Text", sharedValues())
export const PANEL_HINT = guide("instructions/panel").section("Text")

export type Tool = {
  description: string
  // The description of one parameter. A nested field is named by its path, such as blocks.id.
  param: (name: string) => string
}

const tools = new Map<ToolName, Tool>()

// A tool's description and parameter descriptions, from its file in packages/guidance.
export function toolText(name: ToolName): Tool {
  let found = tools.get(name)
  if (!found) {
    const file = guide(`tools/${name}`)
    const shared = sharedValues()
    found = {
      description: file.section("Description", shared),
      param: (param) => file.item("Parameters", param, shared),
    }
    tools.set(name, found)
  }
  return found
}
