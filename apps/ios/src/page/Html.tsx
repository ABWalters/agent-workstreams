// An <Html> preview in its own small web view. The hub serves it sandboxed (an opaque origin with no
// network), and the view goes nowhere else: it keeps no cookies, opens no window and follows no link.
// The page only tells its height.
import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { WebView } from "react-native-webview"
import { useHubSource } from "../ui/HubImage.tsx"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { type } from "./text.ts"

const MIN = 40
const MAX = 2000

// The hub's page reports its height to its parent, which here is the page itself.
const RELAY = `window.addEventListener("message", (e) => {
  const height = e.data && e.data.threadwranglerHeight
  if (typeof height === "number") window.ReactNativeWebView.postMessage(String(height))
})
true`

export function Html({ uri, height, alt }: { uri?: string; height?: string; alt?: string }) {
  const [shown, setShown] = useState(Number(height) || 420)
  const source = useHubSource(uri ?? "", { pin: true })
  if (!uri) return <T style={[type.small, type.muted]}>Live preview: {alt ?? "not shown"}</T>
  if (!source) return <View style={[styles.box, { height: shown }]} />
  return (
    <View style={[styles.box, { height: shown }]}>
      <WebView
        source={source}
        accessibilityLabel={alt ?? "Live preview"}
        injectedJavaScriptBeforeContentLoaded={RELAY}
        onMessage={(e) => {
          const reported = Number(e.nativeEvent.data)
          if (Number.isFinite(reported)) setShown(Math.min(Math.max(Math.ceil(reported), MIN), MAX))
        }}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(request) => request.url === uri}
        incognito
        sharedCookiesEnabled={false}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowFileAccess={false}
        allowsLinkPreview={false}
        scrollEnabled={shown >= MAX}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    marginVertical: 8,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    overflow: "hidden",
  },
})
