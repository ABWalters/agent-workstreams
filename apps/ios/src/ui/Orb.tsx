// A workstream's mark, in the same colours as on the web (the core picks the mix from the id).
import { mixFor, type Tint } from "@status-hub/core"
import { View } from "react-native"
import { color } from "./theme.ts"

// theme.css's --orb-* tokens.
export const TINT_HEX: Record<Tint, string> = {
  cobalt: "#4352cf",
  indigo: "#262c8a",
  sky: "#5db3f2",
  violet: "#8b6cf0",
  ice: "#dfe8ff",
  teal: "#33c2ae",
  coral: "#ff8a6b",
  ink: "#1f2330",
}

type Props = {
  id: string
  size?: number
  // Greyed: what it stands for did not open.
  dead?: boolean
}

export function Orb({ id, size = 32, dead }: Props) {
  const mix = mixFor(id)
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: dead ? color.neutral : TINT_HEX[mix.core],
        opacity: dead ? 0.68 : 1,
        experimental_backgroundImage: dead
          ? undefined
          : [
              `radial-gradient(circle at 26% 28%, ${TINT_HEX[mix.sweep]} 0%, transparent 60%)`,
              `radial-gradient(circle at 78% 72%, ${TINT_HEX[mix.glint]} 0%, transparent 50%)`,
            ].join(", "),
      }}
    />
  )
}
