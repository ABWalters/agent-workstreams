// Text sizes on an iPad. Body text is 17pt there and 15pt on an iPhone. Every other size and line
// height scales by the same factor, so the steps between them keep their ratios. Pure, so a test
// can check it without the device; `pt` in ui/theme.ts asks the device.
export const IPAD_TEXT_SCALE = 17 / 15

export function scaledPoints(points: number, iPad: boolean): number {
  return iPad ? Math.round(points * IPAD_TEXT_SCALE) : points
}
