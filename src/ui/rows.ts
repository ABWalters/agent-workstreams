// Keeps the previous object for each row whose content did not change, so a re-read does not remount
// the row: its open Ask, focus and selection stay as they were. Rows are matched by key.
export function keepRows<T>(
  prev: readonly T[] | undefined,
  next: readonly T[],
  key: (row: T) => string,
): T[] {
  if (!prev) return [...next]
  const before = new Map(prev.map((row) => [key(row), row]))
  return next.map((row) => {
    const old = before.get(key(row))
    return old !== undefined && JSON.stringify(old) === JSON.stringify(row) ? old : row
  })
}
