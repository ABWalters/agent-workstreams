// A workstream's mark, in the same colours as on the web (the core picks the mix from the id).
import { mixFor, type Tint } from "@status-hub/core"
import { View } from "react-native"

// theme.css's --orb-* tokens.
const HEX: Record<Tint, string> = {
  cobalt: "#4352cf",
  indigo: "#262c8a",
  sky: "#5db3f2",
  violet: "#8b6cf0",
  ice: "#dfe8ff",
  teal: "#33c2ae",
  coral: "#ff8a6b",
  ink: "#1f2330",
}

export function Orb({ id, size = 32 }: { id: string; size?: number }) {
  const mix = mixFor(id)
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: HEX[mix.core],
        experimental_backgroundImage: [
          `radial-gradient(circle at 26% 28%, ${HEX[mix.sweep]} 0%, transparent 60%)`,
          `radial-gradient(circle at 78% 72%, ${HEX[mix.glint]} 0%, transparent 50%)`,
        ].join(", "),
      }}
    />
  )
}
