import { StyleSheet } from "react-native"
import { pt } from "./theme.ts"

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#ffffff" },
  panel: {
    flex: 1,
    justifyContent: "center",
    gap: 16,
    padding: 24,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  title: { fontSize: pt(24), fontWeight: "600", color: "#111111" },
  text: { fontSize: pt(16), color: "#555555" },
  input: {
    borderWidth: 1,
    borderColor: "#cccccc",
    borderRadius: 10,
    padding: 14,
    fontSize: pt(16),
  },
  button: { backgroundColor: "#111111", borderRadius: 10, padding: 14, alignItems: "center" },
  buttonText: { color: "#ffffff", fontSize: pt(16), fontWeight: "600" },
  disabled: { opacity: 0.4 },
  link: { minHeight: 44, justifyContent: "center", alignItems: "center" },
})
