// The grain orb as inline SVG. The agent's mark is cobalt; a workstream's colours come from its id.
// Motion follows the state (theme.css): active swirls, waiting breathes, blocked is greyed and
// dimmed, finished and idle stay still. Every instance gets its own gradient ids, because inline
// SVG shares the page.

import type { WorkstreamState } from "@status-hub/contract"
import { createUniqueId, For } from "solid-js"
import {
  AGENT_MIX,
  GRAIN,
  grainMatrix,
  type Mix,
  MOTION,
  mixFor,
  type OrbMotion,
  type OrbSize,
  PALETTE,
} from "../orb.ts"

const col = (name: string) => `var(--orb-${name})`

export function Orb(props: {
  size?: OrbSize
  // A workstream's id gives its colours; without one the orb is the agent's own (cobalt).
  id?: string
  state?: WorkstreamState
  class?: string
}) {
  const uid = createUniqueId()
  const mix = (): Mix => (props.id ? mixFor(props.id) : AGENT_MIX)
  const motion = (): OrbMotion => MOTION[props.state ?? "active"]
  const size = () => props.size ?? 16
  const body = () => (
    <g clip-path={`url(#${uid}-clip)`}>
      <circle cx="24" cy="24" r={GRAIN.coreRadius} fill={col(mix().core)} />
      <g transform={`rotate(${mix().angle} 24 24)`}>
        <g class={motion() === "swirl" ? "orb-spin" : undefined}>
          <circle
            cx={GRAIN.sweep.cx}
            cy={GRAIN.sweep.cy}
            r={GRAIN.sweep.r}
            fill={`url(#${uid}-b-${mix().sweep})`}
          />
          <circle
            cx={GRAIN.glint.cx}
            cy={GRAIN.glint.cy}
            r={GRAIN.glint.r}
            fill={`url(#${uid}-b-${mix().glint})`}
          />
        </g>
        <g class={motion() === "swirl" ? "orb-drift" : undefined}>
          <circle
            cx={GRAIN.ice.cx}
            cy={GRAIN.ice.cy}
            r={GRAIN.ice.r}
            fill={`url(#${uid}-b-ice)`}
            opacity={GRAIN.ice.opacity}
          />
        </g>
      </g>
      <circle cx="24" cy="24" r={GRAIN.coreRadius} fill={`url(#${uid}-shade)`} />
      <rect
        width="48"
        height="48"
        fill="var(--card)"
        filter={`url(#${uid}-grain)`}
        opacity={GRAIN.light.opacity}
      />
    </g>
  )
  return (
    <svg
      class={`orb orb-${motion()} inline-block shrink-0 align-middle ${props.class ?? ""}`}
      width={size()}
      height={size()}
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`${uid}-clip`}>
          <circle cx="24" cy="24" r="23" />
        </clipPath>
        <For each={[...PALETTE]}>
          {(name) => (
            <radialGradient id={`${uid}-b-${name}`}>
              <stop offset="0" style={{ "stop-color": col(name), "stop-opacity": 1 }} />
              <stop
                offset={GRAIN.blob.midStop}
                style={{ "stop-color": col(name), "stop-opacity": GRAIN.blob.midAlpha }}
              />
              <stop offset="1" style={{ "stop-color": col(name), "stop-opacity": 0 }} />
            </radialGradient>
          )}
        </For>
        <linearGradient id={`${uid}-shade`} x1=".15" y1=".1" x2=".85" y2=".95">
          <stop
            offset="0"
            style={{ "stop-color": "var(--card)", "stop-opacity": GRAIN.shade.from }}
          />
          <stop offset=".5" style={{ "stop-color": "var(--card)", "stop-opacity": 0 }} />
          <stop offset="1" style={{ "stop-color": col("ink"), "stop-opacity": GRAIN.shade.to }} />
        </linearGradient>
        <filter id={`${uid}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency={GRAIN.noise.frequency}
            numOctaves={GRAIN.noise.octaves}
            seed={GRAIN.noise.seed}
            stitchTiles="stitch"
          />
          <feColorMatrix values={grainMatrix(size())} />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
      {motion() === "breathe" ? <g class="orb-breathe">{body()}</g> : body()}
    </svg>
  )
}
