// Whether a finger that lifts has travelled too far since it came down to have meant a tap. React
// Native still calls a press for a drag that ends inside the pressed view.
const SLOP = 10

export type Point = { pageX: number; pageY: number }

export const dragged = (from: Point | null, to: Point): boolean =>
  !!from && Math.hypot(to.pageX - from.pageX, to.pageY - from.pageY) > SLOP
