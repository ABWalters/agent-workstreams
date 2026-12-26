// DESIGN.md's type scale (theme.css --text-*), in points. `pt` makes it larger on an iPad.
import { Platform, StyleSheet } from "react-native"
import { color, font, pt } from "../ui/theme.ts"

export const mono = Platform.select({ ios: "Menlo", default: "monospace" })

export const type = StyleSheet.create({
  title: {
    fontFamily: font.serifMedium,
    fontSize: pt(32),
    lineHeight: pt(36),
    letterSpacing: -0.6,
  },
  heading: { fontFamily: font.serifMedium, fontSize: pt(22), lineHeight: pt(28) },
  lede: { fontFamily: font.serifMedium, fontSize: pt(19), lineHeight: pt(27) },
  body: { fontSize: pt(15), lineHeight: pt(23) },
  strong: { fontFamily: font.medium, fontSize: pt(15), lineHeight: pt(20) },
  small: { fontSize: pt(13), lineHeight: pt(18) },
  caption: { fontSize: pt(12), lineHeight: pt(16) },
  muted: { color: color.mutedForeground },
  bold: { fontFamily: font.bold },
  italic: { fontFamily: font.italic },
  struck: { textDecorationLine: "line-through", color: color.mutedForeground },
  link: { color: color.agentInk, textDecorationLine: "underline" },
  code: { fontFamily: mono, fontSize: pt(13), backgroundColor: color.muted },
})
