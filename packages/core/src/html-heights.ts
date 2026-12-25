// What an <Html> preview reported the last time it was drawn, so opening it again reserves that
// height instead of jumping from the authored one. Named by content, so it stays true.
const heights = new Map<string, number>()

export const htmlHeights = {
  get: (address: string, authored?: string): number =>
    heights.get(address) ?? (Number(authored) || 420),
  set: (address: string, height: number) => void heights.set(address, height),
}
