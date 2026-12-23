// "One line": the loader's drawing. The orb draws the rows of the page in one stroke, goes back up
// the margin and draws them again. Plain numbers, so the web (SVG) and the app (react-native-svg)
// draw the same thing. The "worklet" lines let the app run these off its JS thread.

export const LINE_MAX_WIDTH = 600
export const LINE_ORB = 24
export const LINE_FADE_IN_MS = 240
export const LINE_REEL_MS = 220
// The tails behind the orb, longest and faintest first.
export const LINE_TRAILS = [
  { length: 250, opacity: 0.28 },
  { length: 160, opacity: 0.4 },
  { length: 80, opacity: 0.85 },
]

const SAMPLES = 120
const ROW_Y = 14

export type LoaderLine = {
  d: string
  width: number
  height: number
  length: number
  // One lap.
  duration: number
  // How far along the line the orb is, and where, at even steps of a lap.
  at: number[]
  x: number[]
  y: number[]
  // Where a failed opening cuts the line: part way through the third row.
  cut: number
}

type Piece = { length: number; point: (t: number) => [number, number] }

const straight = (x0: number, y0: number, x1: number, y1: number): Piece => ({
  length: Math.hypot(x1 - x0, y1 - y0),
  point: (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t],
})

// Angles in quarter turns, clockwise from the positive x axis (screen coordinates).
const arc = (cx: number, cy: number, r: number, from: number, turn: number): Piece => ({
  length: Math.abs(turn) * (Math.PI / 2) * r,
  point: (t) => {
    const a = (from + turn * t) * (Math.PI / 2)
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  },
})

const smooth = (x: number) => x * x * (3 - 2 * x)

export function loaderLine(width: number, wide = false): LoaderLine {
  const gap = wide ? 48 : 42
  const r = gap / 2
  const right = width - r - 8
  const left = 34 + r
  const short = Math.round(width * 0.66)
  const [y, y1, y2, y3] = [ROW_Y, ROW_Y + gap, ROW_Y + 2 * gap, ROW_Y + 3 * gap]
  const back = r - 2
  const d =
    `M${r} ${y}H${right}A${r} ${r} 0 0 1 ${right} ${y1}H${left}A${r} ${r} 0 0 0 ${left} ${y2}` +
    `H${short}A${r} ${r} 0 0 1 ${short} ${y3}H${r}A${back} ${back} 0 0 1 2 ${y3 - back}` +
    `V${y + back}A${back} ${back} 0 0 1 ${r} ${y}Z`
  const pieces = [
    straight(r, y, right, y),
    arc(right, y + r, r, -1, 2),
    straight(right, y1, left, y1),
    arc(left, y1 + r, r, 3, -2),
    straight(left, y2, short, y2),
    arc(short, y2 + r, r, -1, 2),
    straight(short, y3, r, y3),
    arc(r, y3 - back, back, 1, 1),
    straight(2, y3 - back, 2, y + back),
    arc(r, y + back, back, 2, 1),
  ]
  const length = pieces.reduce((sum, p) => sum + p.length, 0)
  const point = (distance: number): [number, number] => {
    let rest = distance
    for (const piece of pieces) {
      if (rest <= piece.length) return piece.point(piece.length ? rest / piece.length : 0)
      rest -= piece.length
    }
    return [r, y]
  }
  // Four legs, each a row and its turn. Each eases a little, so a row reads as one stroke.
  const leg = (from: number) => (pieces[from]?.length ?? 0) + (pieces[from + 1]?.length ?? 0)
  const legs = [leg(0), leg(2), leg(4)]
  legs.push(length - legs.reduce((a, b) => a + b))
  const time = legs.map(Math.sqrt)
  const total = time.reduce((a, b) => a + b)
  const distance = (u: number) => {
    let t = u * total
    let done = 0
    for (let i = 0; i < legs.length; i++) {
      const span = time[i] as number
      const size = legs[i] as number
      if (t <= span || i === legs.length - 1) {
        const x = Math.min(1, t / span)
        return Math.min(length, done + size * (x * 0.55 + smooth(x) * 0.45))
      }
      t -= span
      done += size
    }
    return length
  }
  const at = Array.from({ length: SAMPLES + 1 }, (_, i) => distance(i / SAMPLES))
  const points = at.map(point)
  return {
    d,
    width,
    height: y3 + 14,
    length,
    duration: wide ? 3800 : 3400,
    at,
    x: points.map((p) => p[0]),
    y: points.map((p) => p[1]),
    cut: (legs[0] as number) + (legs[1] as number) + (short - left) * 0.52,
  }
}

export type LineFrame = {
  x: number
  y: number
  // Where the orb is along the line, and how much of the line is drawn.
  head: number
  drawn: number
  lap: number
}

const between = (values: number[], i: number, f: number) => {
  "worklet"
  const a = values[i] as number
  return a + ((values[i + 1] ?? a) - a) * f
}

export function lineFrame(line: LoaderLine, elapsed: number): LineFrame {
  "worklet"
  const u = (elapsed % line.duration) / line.duration
  const step = u * (line.at.length - 1)
  const i = Math.floor(step)
  const head = between(line.at, i, step - i)
  const lap = Math.floor(elapsed / line.duration)
  return {
    x: between(line.x, i, step - i),
    y: between(line.y, i, step - i),
    head,
    drawn: lap === 0 ? head : line.length,
    lap,
  }
}

// The dash that shows `shown` units of the line ending at `end`.
export function lineDash(length: number, end: number, shown: number) {
  "worklet"
  const on = Math.max(0.01, Math.min(shown, length))
  return { array: [on, Math.max(0, length - on)], offset: on - end }
}

// A tail is no longer than what has been drawn on the first lap.
export function trailDash(line: LoaderLine, frame: LineFrame, tail: number) {
  "worklet"
  return lineDash(line.length, frame.head, frame.lap === 0 ? Math.min(tail, frame.head) : tail)
}

// The point this far along the line, between the two samples around it.
export function lineAt(line: LoaderLine, distance: number): { x: number; y: number } {
  "worklet"
  const d = ((distance % line.length) + line.length) % line.length
  let i = 0
  while (i < line.at.length - 2 && (line.at[i + 1] as number) < d) i++
  const from = line.at[i] as number
  const span = (line.at[i + 1] as number) - from
  const f = span > 0 ? Math.min(1, (d - from) / span) : 0
  return { x: between(line.x, i, f), y: between(line.y, i, f) }
}

// Reduced motion: the orb rests here on a fully drawn line.
export function lineRest(line: LoaderLine) {
  "worklet"
  return line.length * 0.14
}
