// The words and numbers of a WorkInProgress block, shared by the hub and the viewer.

// `expect=` is a rough length: "30 min" or "2 h". Null when it is not one of those.
export function expectMinutes(text: string | undefined): number | null {
  const match = /^([1-9]\d{0,2}) (min|h)$/.exec(text ?? "")
  if (!match) return null
  return Number(match[1]) * (match[2] === "h" ? 60 : 1)
}

export function elapsedWords(since: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(since)) / 60_000))
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`
}

export function expectWords(expect: string): string {
  return `of about ${expect.replace(" min", "")}`
}
