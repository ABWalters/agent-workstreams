// The help tool's topics. Each topic is a file in packages/guidance/text/help: its rules, then its
// copyable MDX examples. Every example is checked by the real block validator in a test, so a rule
// change that breaks an example fails the build. The length limits are filled in from guidance.ts.
import { guide, type HelpName, helpNames } from "@threadwrangler/guidance"
import { sharedValues } from "./guidance.ts"

export type Example = { title: string; mdx: string }
export type Topic = { name: string; title: string; body: string; examples: Example[] }

const topics = new Map<HelpName, Topic>()

function topicOf(name: HelpName): Topic {
  let found = topics.get(name)
  if (!found) {
    const file = guide(name)
    found = {
      name: name.slice("help/".length),
      title: file.meta.title,
      body: file.whole(sharedValues()),
      examples: file.examples(),
    }
    topics.set(name, found)
  }
  return found
}

// Every topic, in the order the help tool lists them. For tests and for a check of the examples.
export function allTopics(): Topic[] {
  return helpNames().map(topicOf)
}

export function findTopic(name: string): Topic | undefined {
  const key = `help/${name.trim().toLowerCase()}` as HelpName
  return helpNames().includes(key) ? topicOf(key) : undefined
}

// The topics a call asks for, in the order asked. `missing` lists the names that match no topic.
export function findTopics(names: string[]): { found: Topic[]; missing: string[] } {
  const found: Topic[] = []
  const missing: string[] = []
  for (const name of names) {
    const topic = findTopic(name)
    if (topic) found.push(topic)
    else missing.push(name)
  }
  return { found, missing }
}

export function topicNames(): string {
  return allTopics()
    .map((topic) => topic.name)
    .join(", ")
}

// The topic as the agent reads it: its title, then its rules and examples as written in its file.
export function renderTopic(topic: Topic): string {
  return `# ${topic.title}\n\n${topic.body}`
}

// The MDX topic a validation error should send the agent to.
export function topicFor(message: string): string {
  // Limit messages say "the limit is" or "must be one line", whatever block they came from.
  if (/the limit is|must be one line|soft limit|is empty/.test(message)) return "limits"
  if (/\b(Asks?|Option|ActionRequired)\b/.test(message) && !/details/.test(message)) return "asking"
  if (/\b[Mm]essage\b/.test(message)) return "messages"
  if (
    /<(details|summary|br|kbd|sub|sup)>|not an allowed component|Markdown image|footnote/i.test(
      message,
    )
  ) {
    return /put_asset|asset/.test(message) ? "images" : "markdown"
  }
  if (/\b(Image|Html)\b|put_asset|asset/.test(message)) return "images"
  if (/\bsvg\b/i.test(message)) return "svg"
  if (/mermaid/i.test(message)) return "diagrams"
  if (/\b(code|diff|Diff|hunk|fence)\b/.test(message)) return "code"
  if (/\b(Responses?|answer)\b/i.test(message)) return "responses"
  return "blocks"
}
