// The grain orb: the hub's agent mark and each workstream's mark (design/orbs.js, grain variant).
// Pure data: the palette names, the mix from an id, and every grain parameter in one place
// (GRAIN), so a retune for small sizes touches one object. Colours are the --orb-* tokens in
// theme.css; this file names them and never holds a colour.
import type { WorkstreamState } from "@status-hub/contract"

export { AGENT_MIX, type Mix, mixFor, PALETTE, type Tint } from "@status-hub/core"

// Grain parameters, in the 48-unit orb space. Tune here only.
export const GRAIN = {
  coreRadius: 23,
  sweep: { cx: 12, cy: 14, r: 25 },
  glint: { cx: 38, cy: 34, r: 21 },
  ice: { cx: 31, cy: 8, r: 15, opacity: 0.55 },
  // Light: a flat white wash over the top-left; shade: the terminator, darker at the bottom right.
  light: { opacity: 0.2 },
  shade: { from: 0.22, to: 0.38 },
  // Film grain: fractal noise at this frequency, thinned to speckles, laid over the body. Its
  // strength steps down with the orb's size (see grainAlpha): fine grain turns to noise when small.
  noise: {
    frequency: 0.6,
    octaves: 2,
    seed: 7,
    alpha: { 32: 0.2, 24: 0.13, 16: 0.06 },
    speckle: { gain: -1.4, offset: 1.1 },
  },
  // Blob falloff: solid to 55% (alpha 0.75), then clear at the edge.
  blob: { midStop: 0.55, midAlpha: 0.75 },
} as const

// Motion by state. A workstream's state maps to one of these; the classes live in theme.css.
export type OrbMotion = "swirl" | "breathe" | "still" | "blocked"
export const MOTION: Record<WorkstreamState, OrbMotion> = {
  active: "swirl",
  waiting: "breathe",
  finished: "still",
  blocked: "blocked",
}

// The grain strength for an orb of this size: the step it reaches (32 and up, 24, 16).
export function grainAlpha(size: number): number {
  const step = ([32, 24, 16] as const).find((s) => size >= s) ?? 16
  return GRAIN.noise.alpha[step]
}

// The feColorMatrix values that thin the noise to speckles, scaled to the size's strength.
export function grainMatrix(size: number): string {
  const k = grainAlpha(size) / GRAIN.noise.alpha[32]
  const { gain, offset } = GRAIN.noise.speckle
  const zeros = Array(15).fill("0").join(" ")
  return `${zeros} 0 0 0 ${(gain * k).toFixed(3)} ${(offset * k).toFixed(3)}`
}

export const ORB_SIZES = [16, 24, 32, 48] as const
export type OrbSize = (typeof ORB_SIZES)[number]
