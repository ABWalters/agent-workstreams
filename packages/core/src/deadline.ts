// Reads again when the hub says something turns by time alone: no write announces it. It is told
// how long is left, so a client whose clock differs is not early or late.
const AT_LEAST_MS = 1000

export function createDeadline(run: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const clear = () => clearTimeout(timer)
  return {
    // The soonest of what is left; none of them waits for nothing.
    set(left: (number | undefined)[]) {
      clear()
      const due = left.filter((ms) => ms !== undefined)
      if (due.length > 0) timer = setTimeout(run, Math.max(AT_LEAST_MS, Math.min(...due)))
    },
    clear,
  }
}
