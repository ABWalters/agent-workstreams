// Which colours a workstream's orb has. The same id gives the same orb on every client.
export const PALETTE = ["cobalt", "indigo", "sky", "violet", "ice", "teal", "coral", "ink"] as const
export type Tint = (typeof PALETTE)[number]

export type Mix = { core: Tint; sweep: Tint; glint: Tint; angle: number }

const BLUES: Tint[] = ["cobalt", "sky", "violet", "indigo"]
const ACCENTS: Tint[] = ["teal", "coral"]

// The agent's own mark is fixed: cobalt with sky and violet.
export const AGENT_MIX: Mix = { core: "cobalt", sweep: "sky", glint: "violet", angle: 0 }

// FNV-1a, 32-bit, then murmur3's fmix32 so the low bits are well mixed. Stable everywhere.
function hash(s: string): number {
  let h = 0x811c9dc5
  for (const ch of s) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

// A workstream's mix: core and sweep from the blues, glint an accent half the time, and the angle
// that turns the mesh. The same id always gives the same orb.
export function mixFor(id: string): Mix {
  const h = hash(id)
  const core = BLUES[h % 4]
  let sweep = BLUES[(h >>> 2) % 4]
  if (sweep === core) sweep = BLUES[(BLUES.indexOf(core) + 2) % 4]
  const glint = (h >>> 4) & 1 ? ACCENTS[(h >>> 5) & 1] : BLUES[(BLUES.indexOf(core) + 1) % 4]
  return { core, sweep, glint, angle: (h >>> 8) % 360 }
}
