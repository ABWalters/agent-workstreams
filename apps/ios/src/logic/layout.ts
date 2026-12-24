// Which layout a window gets. Two columns (the list beside the page) need a wide window in
// landscape. A tall iPad in portrait is one column, like a phone, so the page keeps the full width.
export const WIDE = 700

export function isWideLayout(width: number, height: number): boolean {
  return width >= WIDE && width > height
}
