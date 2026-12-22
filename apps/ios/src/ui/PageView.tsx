// A page of the hub in a web view. It keeps the drafts and Send; the app draws the bars and, when the
// hub's page asks for it, the composer.
// Every navigation goes through `decide`; the library's own allow-list is opened up because it
// would otherwise launch whatever it refuses, even for a frame.

import { assetsUrl, createStore, FILTER_KEY, type Reply, type ReplyState } from "@status-hub/core"
import { getRandomBytes } from "expo-crypto"
import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { useEffect, useRef, useState } from "react"
import { StyleSheet, type TextInputInstance, View } from "react-native"
import { KeyboardStickyView, useKeyboardState } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { WebView } from "react-native-webview"
import { reply as bridgeReply, CAPABILITIES } from "../../../../packages/contract/src/bridge.ts"
import { NativeComposer } from "../composer/NativeComposer.tsx"
import { bootstrapScript, commandScript, receive, replyScript } from "../logic/bridge-host.ts"
import { filterScript, hideChrome, move, pageMenuScript } from "../logic/chrome.ts"
import { pageBottom } from "../logic/composer-layout.ts"
import { canOpenOutside, decide } from "../logic/links.ts"
import { perform } from "../native/actions.ts"
import { useHub, useStore } from "./hub.tsx"
import { Problem } from "./Problem.tsx"

const newSecret = () =>
  Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("")

function openOutside(url: string) {
  if (!canOpenOutside(url)) return
  const open = url.startsWith("mailto:") ? Linking.openURL : WebBrowser.openBrowserAsync
  open(url).catch(() => {})
}

// Stands in until a page speaks.
const silent = createStore<ReplyState>({ page: null, uploads: [], problem: null, undo: null })

const idOf = (url: string) => /\/w\/([^/?#]+)/.exec(url)?.[1]

type Props = {
  path: string
  // The whole web app, with its own bars and links.
  full?: boolean
  // The app's bar has this page's menu, so the page hides its own.
  nativeMenu?: boolean
  onHome?: () => void
  onPage?: (id: string) => void
}

export function PageView({ path, full, nativeMenu = false, onHome, onPage }: Props) {
  const hub = useHub()
  const { origin, change } = hub
  const view = useRef<WebView<object>>(null)
  const secret = useRef<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  // Where the web view is: a pushed notice's address redirects to its workstream.
  const [address, setAddress] = useState(path)
  const keyboard = useKeyboardState((k) => (k.isVisible ? k.height : 0))
  const [height, setHeight] = useState(0)
  const insets = useSafeAreaInsets()
  // The composer of the workstream shown; it speaks once the page does.
  const [reply, setReply] = useState<Reply | null>(null)
  const connected = useRef<Reply | null>(null)
  const shown = useStore(reply ?? silent).page
  useEffect(() => () => connected.current?.detachPage(), [])
  const connect = (id: string) => {
    const next = hub.reply(id)
    if (connected.current === next) return next
    connected.current?.detachPage()
    connected.current = next
    setReply(next)
    next.attachPage(
      (command) => view.current?.injectJavaScript(commandScript(command, origin)),
      () => view.current?.reload(),
    )
    return next
  }
  useEffect(() => {
    view.current?.injectJavaScript(pageMenuScript(nativeMenu))
  }, [nativeMenu])
  if (failed) {
    return <Problem message={failed} onRetry={() => setFailed(null)} onChange={change} />
  }
  const id = idOf(address)
  const page = (
    <WebView<object>
      ref={view}
      source={{ uri: `${origin}${path}` }}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(request) => {
        const top = request.isTopFrame !== false
        const decision = decide(request.url, top, origin)
        if (decision === "external") openOutside(request.url)
        if (decision !== "allow") return false
        if (full || !top) return true
        // Once a notice's address has led to its workstream, that is the page shown.
        const at = path.startsWith("/p/") && id ? `/w/${id}` : path
        const next = move(request.url, at)
        if (next.to === "home") onHome?.()
        if (next.to === "page") onPage?.(next.id)
        return next.to === "stay"
      }}
      onOpenWindow={(event) => openOutside(event.nativeEvent.targetUrl)}
      injectedJavaScriptBeforeContentLoaded={
        full ? undefined : filterScript(hub.ports.storage.get(FILTER_KEY)) + hideChrome
      }
      onNavigationStateChange={(state) => setAddress(state.url)}
      onLoadStart={() => {
        connected.current?.detachPage()
        connected.current = null
      }}
      // A new secret for each load. A new document never learns an older one.
      onLoadEnd={() => {
        secret.current = newSecret()
        // The whole web app keeps its own composer.
        const offered = full ? CAPABILITIES.filter((c) => c !== "drafts") : CAPABILITIES
        view.current?.injectJavaScript(bootstrapScript(secret.current, origin, offered))
        if (!full) view.current?.injectJavaScript(hideChrome)
        view.current?.injectJavaScript(pageMenuScript(nativeMenu))
      }}
      onMessage={async (event) => {
        const incoming = receive(event.nativeEvent, secret.current, origin)
        if (incoming.kind === "ignore") return
        let answer = incoming.kind === "answer" ? incoming.answer : null
        if (incoming.kind === "request") {
          const { request } = incoming
          // What concerns the composer goes to the workstream of the page that said it.
          const from = idOf(event.nativeEvent.url)
          if (
            request.type === "haptics.play" ||
            request.type === "push.register" ||
            request.type === "hub.change"
          ) {
            answer = await perform(request, change)
          } else if (from) {
            connect(from).receive(request)
            answer = bridgeReply(request.id, "ok")
          }
        }
        if (!answer) return
        view.current?.injectJavaScript(replyScript(answer, origin))
      }}
      onError={(event) => setFailed(event.nativeEvent.description)}
      // An error page (a proxy's 502, a refused Host) has no way to change the hub. iOS reports
      // the main frame only.
      onHttpError={(event) =>
        setFailed(`The hub answered with HTTP ${event.nativeEvent.statusCode}.`)
      }
      onContentProcessDidTerminate={() => view.current?.reload()}
      contentInsetAdjustmentBehavior="never"
      mediaCapturePermissionGrantType="grantIfSameHostElseDeny"
      allowsInlineMediaPlayback
      allowsBackForwardNavigationGestures={full}
      allowsLinkPreview={false}
      pullToRefreshEnabled
    />
  )
  if (full) return page
  const open = !!shown && !shown.hidden
  const bottom = pageBottom({ composer: open ? height : null, keyboard, safe: insets.bottom })
  return (
    <View style={styles.page}>
      <View style={[styles.page, { marginBottom: bottom }]}>{page}</View>
      {reply && shown && (
        <KeyboardStickyView
          style={[styles.composer, shown.hidden && styles.hidden]}
          offset={{ opened: insets.bottom }}
        >
          <View style={{ paddingBottom: insets.bottom }}>
            <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
              <NativeComposer
                key={reply.workstream}
                reply={reply}
                assets={assetsUrl(origin, id ?? reply.workstream)}
                onHome={() => onHome?.()}
                onPage={(next) => onPage?.(next)}
              />
            </View>
          </View>
        </KeyboardStickyView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  composer: { position: "absolute", left: 0, right: 0, bottom: 0 },
  hidden: { display: "none" },
})
