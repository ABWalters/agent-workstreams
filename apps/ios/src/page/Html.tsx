// An <Html> preview in its own small web view. The hub serves it sandboxed (an opaque origin with no
// network), and the view goes nowhere else: it keeps no cookies, opens no window and follows no link.
// The page only tells its height.
import { htmlHeights } from "@threadwrangler/core"
import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { WebView } from "react-native-webview"
import { useHubSource } from "../ui/HubImage.tsx"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { Failed, Waiting } from "../ui/Waiting.tsx"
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
  const [shown, setShown] = useState(() => htmlHeights.get(uri ?? "", height))
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const [attempt, setAttempt] = useState(0)
  const source = useHubSource(uri ?? "", { pin: true })
  if (!uri) return <T style={[type.small, type.muted]}>Live preview: {alt ?? "not shown"}</T>
  if (!source) {
    return (
      <View style={[styles.box, { height: shown }]}>
        <Waiting />
      </View>
    )
  }
  return (
    <View style={[styles.box, { height: shown }]}>
      <WebView
        key={attempt}
        onLoadEnd={() => setState((was) => (was === "failed" ? was : "ready"))}
        onError={() => setState("failed")}
        onHttpError={() => setState("failed")}
        source={source}
        accessibilityLabel={alt ?? "Live preview"}
        injectedJavaScriptBeforeContentLoaded={RELAY}
        onMessage={(e) => {
          const reported = Number(e.nativeEvent.data)
          if (!Number.isFinite(reported)) return
          const next = Math.min(Math.max(Math.ceil(reported), MIN), MAX)
          htmlHeights.set(uri, next)
          setShown(next)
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
      {state !== "ready" && (
        <View style={styles.cover}>
          {state === "loading" ? (
            <Waiting />
          ) : (
            <Failed
              what="preview"
              onRetry={() => {
                setState("loading")
                setAttempt(attempt + 1)
              }}
            />
          )}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: color.muted,
  },
  box: {
    marginVertical: 8,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    overflow: "hidden",
  },
})
