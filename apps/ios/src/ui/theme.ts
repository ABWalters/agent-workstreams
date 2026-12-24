// DESIGN.md's tokens, in the hex React Native takes.
import { Platform } from "react-native"

export const color = {
  background: "#ffffff",
  foreground: "#1d1a17",
  muted: "#f4f4f5",
  side: "#f7f7f8",
  mutedForeground: "#6b6e76",
  border: "#e4e4e7",
  borderStrong: "#d4d4d8",
  primary: "#1a1816",
  onPrimary: "#fcfbf9",
  agent: "#4a53c4",
  agentInk: "#363f9e",
  destructive: "#b8332c",
  done: "#6f9a80",
  neutral: "#aaa59e",
  active: "#649a7c",
  agentSoft: "#e8ecfc",
}

// The names expo-font loads in the root layout.
export const font = {
  serif: "Newsreader_600SemiBold",
  serifMedium: "Newsreader_500Medium",
  sans: "HankenGrotesk_400Regular",
  medium: "HankenGrotesk_500Medium",
  bold: "HankenGrotesk_600SemiBold",
  italic: "HankenGrotesk_400Regular_Italic",
}

export const shadow = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  default: {},
})

export const SIDE_WIDTH = 350
// From here up, the list sits beside the page. A narrow Split View stays one column.
export const WIDE = 700
