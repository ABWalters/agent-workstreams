// The hub in a web view. Every navigation goes through `decide`; the library's own allow-list is
// opened up because it would otherwise launch whatever it refuses, even for a frame.
import { getRandomBytes } from "expo-crypto"
import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { useRef, useState } from "react"
import { WebView } from "react-native-webview"
import { bootstrapScript, receive, replyScript } from "../logic/bridge-host.ts"
import { canOpenOutside, decide } from "../logic/links.ts"
import { perform } from "../native/actions.ts"
import { Problem } from "./Problem.tsx"

const newSecret = () =>
  Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("")

function openOutside(url: string) {
  if (!canOpenOutside(url)) return
  const open = url.startsWith("mailto:") ? Linking.openURL : WebBrowser.openBrowserAsync
  open(url).catch(() => {})
}

type Props = { origin: string; uri: string; onChangeHub: () => Promise<void> }

export function HubView({ origin, uri, onChangeHub }: Props) {
  const view = useRef<WebView<object>>(null)
  const secret = useRef<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  if (failed) {
    return <Problem message={failed} onRetry={() => setFailed(null)} onChange={onChangeHub} />
  }
  return (
    <WebView<object>
      ref={view}
      source={{ uri }}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(request) => {
        const decision = decide(request.url, request.isTopFrame !== false, origin)
        if (decision === "external") openOutside(request.url)
        return decision === "allow"
      }}
      onOpenWindow={(event) => openOutside(event.nativeEvent.targetUrl)}
      // A new secret for each load. A new document never learns an older one.
      onLoadEnd={() => {
        secret.current = newSecret()
        view.current?.injectJavaScript(bootstrapScript(secret.current, origin))
      }}
      onMessage={async (event) => {
        const incoming = receive(event.nativeEvent, secret.current, origin)
        if (incoming.kind === "ignore") return
        const answer =
          incoming.kind === "answer"
            ? incoming.answer
            : await perform(incoming.request, onChangeHub)
        view.current?.injectJavaScript(replyScript(answer, origin))
      }}
      onError={(event) => setFailed(event.nativeEvent.description)}
      // An error page (a proxy's 502, a refused Host) has no way to change the hub. iOS reports
      // the main frame only.
      onHttpError={(event) =>
        setFailed(`The hub answered with HTTP ${event.nativeEvent.statusCode}.`)
      }
      onContentProcessDidTerminate={() => view.current?.reload()}
      mediaCapturePermissionGrantType="grantIfSameHostElseDeny"
      allowsInlineMediaPlayback
      allowsBackForwardNavigationGestures
      allowsLinkPreview={false}
      pullToRefreshEnabled
    />
  )
}
