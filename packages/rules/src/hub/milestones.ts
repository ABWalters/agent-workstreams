// A thread's goal and milestones: what an agent's write turns into, and the numbered list it reads
// back. `done` and `now` count from 1, as that list does.
import type { Milestone } from "@threadwrangler/contract"
import { ADVICE, LIMITS, lengthProblem } from "@threadwrangler/pages/limits"
import { HubError } from "../errors.ts"

export type Ticks = { done?: number[] | undefined; now?: number[] | undefined }

const limit = (name: "goal" | "milestone", text: string) => {
  const problem = lengthProblem(name, text, LIMITS[name], ADVICE[name], true)
  if (problem) throw new HubError(problem)
}

// Empty clears the goal.
export function goalOf(goal: string): string | undefined {
  const next = goal.trim()
  limit("goal", next)
  return next || undefined
}

// A new list in place of the old. "x " says reached and "> " under way, on the first list only:
// after it, a milestone that stays keeps its state and only `tick` moves one.
export function relist(was: Milestone[], lines: string[], at: string): Milestone[] {
  if (lines.length > LIMITS.milestones) {
    throw new HubError(
      `${lines.length} milestones; a thread holds ${LIMITS.milestones}. Name larger outcomes.`,
    )
  }
  const first = was.length === 0
  const seen = new Set<string>()
  return lines.map((line) => {
    const [, mark, rest = ""] = /^\s*(?:([x>])\s+)?(.*?)\s*$/s.exec(line) ?? []
    if (!rest) throw new HubError("a milestone is empty; name the outcome")
    limit("milestone", rest)
    if (seen.has(rest)) throw new HubError(`milestone "${rest}" is listed twice`)
    seen.add(rest)
    const kept = was.find((m) => m.text === rest)
    if (first) {
      return {
        text: rest,
        ...(mark === "x" ? { reached: at } : mark === ">" ? { started: at } : {}),
      }
    }
    if (mark && mark !== (kept && markOf(kept))) {
      throw new HubError(
        `"${line}": after the first list only notify moves a milestone. List it without "${mark}", then send its number as ${mark === "x" ? "done" : "now"}.`,
      )
    }
    return kept ?? { text: rest, added: true }
  })
}

// `done` reaches those numbers. `now`, when given, is everything under way: the others go back to
// ahead, and a reached one named here is open again.
export function tick(was: Milestone[], { done = [], now }: Ticks, at: string): Milestone[] {
  for (const n of [...done, ...(now ?? [])]) {
    if (!Number.isInteger(n) || n < 1 || n > was.length) {
      throw new HubError(
        was.length === 0
          ? "this thread has no milestones; set them with set_state first"
          : `no milestone ${n}. Milestones:\n${numbered(was)}`,
      )
    }
  }
  const both = done.find((n) => now?.includes(n))
  if (both !== undefined) throw new HubError(`milestone ${both} is in both done and now`)
  return was.map((milestone, i) => {
    const { started, reached, ...rest } = milestone
    if (done.includes(i + 1)) return { ...rest, reached: reached ?? at }
    if (!now) return milestone
    if (now.includes(i + 1)) return { ...rest, started: started ?? at }
    return reached ? { ...rest, reached } : rest
  })
}

const markOf = (m: Milestone) => (m.reached ? "x" : m.started ? ">" : "")

export const numbered = (milestones: Milestone[]) =>
  milestones.map((m, i) => `${i + 1}. ${markOf(m) ? `${markOf(m)} ` : ""}${m.text}`).join("\n")
