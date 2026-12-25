// When a thread has changed a lot since it was titled, the agent's next page write is told to
// check the title: rename the thread, or start a new one for the new goal. Counts live on the page
// (so they survive a restart). Renaming starts them again. Pure: the hub stores the result.

export const TITLE_HINT_ANSWERS = 5
export const TITLE_HINT_REMOVALS = 20
export const TITLE_HINT_MAX = 2
const DAY_MS = 24 * 60 * 60 * 1000

export const TITLE_HINT_TEXT =
  "This thread has changed a lot since it was titled. Rename it, or start a new one?"

export type TitleWatch = {
  // Decisions settled since the thread was titled, or since the last hint.
  answered: number
  // Blocks removed by hand since then.
  removed: number
  // Hints given so far; no more after TITLE_HINT_MAX.
  hints: number
  // When the last hint was given; the next one waits a day.
  hintedAt?: string
}

export function startWatch(): TitleWatch {
  return { answered: 0, removed: 0, hints: 0 }
}

export function countChanges(
  watch: TitleWatch,
  change: { answered?: number; removed?: number },
): TitleWatch {
  return {
    ...watch,
    answered: watch.answered + (change.answered ?? 0),
    removed: watch.removed + (change.removed ?? 0),
  }
}

// Whether the hint is due now. Counts keep building while the day gap runs, so the hint comes on
// the first write after the gap, when the change has already been enough.
export function titleHintDue(watch: TitleWatch, nowMs: number): boolean {
  if (watch.hints >= TITLE_HINT_MAX) return false
  if (watch.answered < TITLE_HINT_ANSWERS && watch.removed < TITLE_HINT_REMOVALS) return false
  if (watch.hintedAt !== undefined && nowMs - Date.parse(watch.hintedAt) < DAY_MS) return false
  return true
}

// The state after a hint is given: the counts restart, and the day gap starts.
export function firedWatch(watch: TitleWatch, at: string): TitleWatch {
  return { answered: 0, removed: 0, hints: watch.hints + 1, hintedAt: at }
}
