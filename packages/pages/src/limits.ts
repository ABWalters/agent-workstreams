// Length limits for what agents write. They apply on write only: a stored block or thread
// is read as it is, so older pages still load. Every number lives in LIMITS so it is easy to tune;
// the help topic "limits" is built from it. Lengths count characters (code points).
export const LIMITS = {
  // Ask question= and Asks title=: one line.
  question: 90,
  // An Option's label: one line.
  optionLabel: 60,
  // Decision question=.
  decisionQuestion: 70,
  // A Decision's answer (its children): one line.
  decisionAnswer: 100,
  // Decision reason= (optional; a reason is discouraged).
  decisionReason: 100,
  // <Notification> text and notify text.
  notification: 200,
  // A thread title: one line.
  title: 80,
  // A thread summary (create_thread, set_state, finish_thread): one line.
  summary: 100,
  // ActionRequired label= and its instructions (the body) and list items.
  actionLabel: 50,
  actionBody: 600,
  actionItems: 6,
  // A Step's text.
  step: 100,
  // A thread's goal, each milestone, and how many it holds.
  goal: 100,
  milestone: 60,
  milestones: 12,
  // An Image's alt=.
  alt: 120,
  // <WorkInProgress> title=, its one line, and how many a page holds.
  workTitle: 60,
  workLine: 140,
  pageWork: 5,
  // Markdown blocks: a warning, not an error, above either size.
  markdownChars: 1500,
  markdownLines: 25,
  // A whole page: live blocks, and the prose of all of them together.
  pageBlocks: 20,
  pageChars: 12000,
} as const

// What the agent should do when a value is over its limit. The error adds the help pointer.
export const ADVICE = {
  question: "Shorten the question to one line. Put the detail in Markdown above the Ask.",
  optionLabel: "Shorten the option to a few words. Put the detail in Markdown above the Ask.",
  decisionQuestion: "Shorten the question to a few words.",
  decisionAnswer: "Give only the decision in one line. Move the detail to reason= or to the repo.",
  decisionReason: "Keep the reason to one short line, or leave it out.",
  notification: "Cut the note to its one main point. Put detail in the repo or a block.",
  title: "Shorten the title to a few words.",
  summary: "Shorten the summary to one line about where the work stands.",
  actionLabel: "Use a short title for the task. Put the steps in the instructions.",
  actionBody: "Keep only the steps the user must take. Put background in Markdown above it.",
  actionItems: "Keep at most six list items. Group the rest or move them to the repo.",
  step: "Shorten the step to one line. Put detail in the repo.",
  goal: "Say the outcome in one line.",
  milestone: "Name the outcome in a few words.",
  alt: "Describe the image in one short sentence.",
  work: "Say what you are doing in a few words. Put detail in the repo.",
} as const

const length = (text: string) => [...text].length

// A problem message when `text` is over `max` (or, with oneLine, has a line break); else null.
// `what` names the field, such as "<Ask> question=". The message says the limit, the actual
// length and the fix; the caller adds where the rule is explained.
export function lengthProblem(
  what: string,
  text: string | undefined,
  max: number,
  advice: string,
  oneLine = false,
): string | null {
  if (text === undefined) return null
  if (oneLine && /[\r\n]/.test(text)) {
    return `${what} must be one line; remove the line break. ${advice}`
  }
  const actual = length(text)
  if (actual <= max) return null
  return `${what} is ${actual} characters; the limit is ${max}. ${advice}`
}

// What an agent wrote in one MDX component: its name, plain attributes, its plain text (trimmed),
// and how many list items it holds directly.
export type Written = {
  name: string
  attrs: Record<string, string | undefined>
  text: string
  items: number
}

// The first limit a component breaks, or null when it is within all of them.
export function componentLimit(written: Written): string | null {
  const { name, attrs, text } = written
  switch (name) {
    case "Ask":
      return lengthProblem(
        "<Ask> question=",
        attrs.question,
        LIMITS.question,
        ADVICE.question,
        true,
      )
    case "Asks":
      return lengthProblem("<Asks> title=", attrs.title, LIMITS.question, ADVICE.question, true)
    case "Option":
      return lengthProblem("<Option> label", text, LIMITS.optionLabel, ADVICE.optionLabel, true)
    case "Decision":
      return (
        lengthProblem(
          "<Decision> question=",
          attrs.question,
          LIMITS.decisionQuestion,
          ADVICE.decisionQuestion,
        ) ??
        lengthProblem(
          "<Decision> answer",
          text,
          LIMITS.decisionAnswer,
          ADVICE.decisionAnswer,
          true,
        ) ??
        lengthProblem(
          "<Decision> reason=",
          attrs.reason,
          LIMITS.decisionReason,
          ADVICE.decisionReason,
        )
      )
    case "Notification":
      return lengthProblem("<Notification> text", text, LIMITS.notification, ADVICE.notification)
    case "ActionRequired":
      return (
        lengthProblem(
          "<ActionRequired> label=",
          attrs.label,
          LIMITS.actionLabel,
          ADVICE.actionLabel,
        ) ??
        lengthProblem(
          "<ActionRequired> instructions",
          text,
          LIMITS.actionBody,
          ADVICE.actionBody,
        ) ??
        (written.items > LIMITS.actionItems
          ? `<ActionRequired> has ${written.items} list items; the limit is ${LIMITS.actionItems}. ${ADVICE.actionItems}`
          : null)
      )
    case "Step":
      return lengthProblem("<Step> text", text, LIMITS.step, ADVICE.step)
    case "WorkInProgress":
      return (
        lengthProblem(
          "<WorkInProgress> title=",
          attrs.title,
          LIMITS.workTitle,
          ADVICE.work,
          true,
        ) ?? lengthProblem("<WorkInProgress> line", text, LIMITS.workLine, ADVICE.work, true)
      )
    case "Image":
      return lengthProblem("<Image> alt=", attrs.alt, LIMITS.alt, ADVICE.alt)
    default:
      return null
  }
}

// Only prose counts: fenced code, mermaid and svg, table rows and <details> bodies are left out,
// because they are reference material the reader skims or opens on purpose.
export function proseOf(source: string): string {
  return source
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm, "")
    .replace(/<details\b[\s\S]*?<\/details>/g, "")
    .split("\n")
    .filter((line) => !/^\s*\|.*\|\s*$/.test(line))
    .join("\n")
}

// What a reader sees of a block's MDX: prose without Html previews, inline SVG or tag syntax.
// The text of question=, title=, label= and reason= is shown, so it stays.
export function visibleProse(source: string): string {
  return proseOf(source)
    .replace(/<Html\b[^>]*?(?:\/>|>[\s\S]*?<\/Html>)/g, "")
    .replace(/<\/?[A-Za-z][\w-]*((?:\s+[\w-]+(?:=(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g, (_tag, attrs) =>
      [...String(attrs).matchAll(/\b(?:question|title|label|reason)=(?:"([^"]*)"|'([^']*)')/g)]
        .map((m) => m[1] ?? m[2])
        .join(" "),
    )
}

export type PageSize = { blocks: number; chars: number; work: number }

export function pageSize(sources: Iterable<string>): PageSize {
  const size = { blocks: 0, chars: 0, work: 0 }
  for (const source of sources) {
    size.blocks += 1
    if (/^\s*<WorkInProgress\b/.test(source)) size.work += 1
    size.chars += length(visibleProse(source).trim())
  }
  return size
}

// The problem with a write that takes a page from `before` to `after`, or null. Only growth in
// WorkInProgress blocks past its limit is refused.
export function workProblem(before: PageSize, after: PageSize): string | null {
  if (after.work > LIMITS.pageWork && after.work > before.work) {
    return `the page would show ${after.work} WorkInProgress blocks; the limit is ${LIMITS.pageWork}. Join related work into one.`
  }
  return null
}

// A soft hint for a write that leaves the page over its block or prose limits, or null when it is
// within both. The write is saved: the agent checks that the page is up to date and on one topic.
export function pageHint(after: PageSize): string | null {
  if (after.blocks <= LIMITS.pageBlocks && after.chars <= LIMITS.pageChars) return null
  return (
    `the page has ${after.blocks} live blocks and ${after.chars} characters of prose; the soft ` +
    `limit is ${LIMITS.pageBlocks} blocks and ${LIMITS.pageChars} characters. The write is saved. ` +
    "Check that the page is all up to date and on one topic: remove stale blocks (remove_block, " +
    "or put_blocks with reset: true), or move a new topic into its own thread."
  )
}

// A soft warning for a Markdown block over the size limits. Null when it is within both.
export function markdownWarning(block: string, source: string): string | null {
  const prose = proseOf(source)
  const chars = length(prose)
  const lines = prose.split("\n").length
  if (chars <= LIMITS.markdownChars && lines <= LIMITS.markdownLines) return null
  const count = `${lines} ${lines === 1 ? "line" : "lines"}`
  return (
    `block "${block}" is ${chars} characters and ${count}; the soft limit is ` +
    `${LIMITS.markdownChars} characters and ${LIMITS.markdownLines} lines. The block is saved. ` +
    "Code, diagrams, tables and <details> do not count. Split the prose into several blocks, or " +
    "move the detail into <details> or to the repo."
  )
}
