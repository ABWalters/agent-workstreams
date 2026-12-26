// The frame and small pieces the page's cards share.
import { StyleSheet } from "react-native"
import { color, font, pt } from "../ui/theme.ts"

export const card = StyleSheet.create({
  box: {
    marginVertical: 4,
    padding: 16,
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.border,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 7 },
  headText: { fontSize: pt(13), fontFamily: font.medium, color: color.mutedForeground },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  grow: { flex: 1 },
  link: { minHeight: 36, justifyContent: "center" },
})
