// DESIGN.md's type scale (theme.css --text-*), in points.
import { Platform, StyleSheet } from "react-native"
import { color, font } from "../ui/theme.ts"

export const mono = Platform.select({ ios: "Menlo", default: "monospace" })

export const type = StyleSheet.create({
  title: { fontFamily: font.serifMedium, fontSize: 32, lineHeight: 36, letterSpacing: -0.6 },
  heading: { fontFamily: font.serifMedium, fontSize: 22, lineHeight: 28 },
  lede: { fontFamily: font.serifMedium, fontSize: 19, lineHeight: 27 },
  body: { fontSize: 15, lineHeight: 23 },
  strong: { fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  small: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
  muted: { color: color.mutedForeground },
  bold: { fontFamily: font.bold },
  italic: { fontFamily: font.italic },
  struck: { textDecorationLine: "line-through", color: color.mutedForeground },
  link: { color: color.agentInk, textDecorationLine: "underline" },
  code: { fontFamily: mono, fontSize: 13, backgroundColor: color.muted },
})
