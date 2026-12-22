// How the hub and every client read a workstream's wire record.
import type { Turn, WorkstreamState } from "./types.ts"

// The one status a workstream shows, everywhere: the page header, Home cards and tabs, pills and the
// Today rail. It reads the stored state and the derived turn, so "Waiting on you" never shows while
// the turn is with the agent. Finished and blocked win over the turn.
export type DisplayKind = "finished" | "blocked" | "needs" | "agent" | "active"

export type Display = { kind: DisplayKind; label: string; since: string | null }

export function displayStatus(state: WorkstreamState, turn: Turn): Display {
  if (state === "finished") return { kind: "finished", label: "Finished", since: null }
  if (state === "blocked") return { kind: "blocked", label: "Blocked", since: null }
  if (turn.turn === "you") return { kind: "needs", label: "Waiting on you", since: turn.since }
  if (turn.turn === "agent") return { kind: "agent", label: "With agent", since: turn.since }
  return { kind: "active", label: "Active", since: null }
}

// "12 min", "2 h", "1 d": how long, in the largest whole unit.
export function idleWords(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, minutes)} min`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`
  return `${Math.floor(minutes / (60 * 24))} d`
}
