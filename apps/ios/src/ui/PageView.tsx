// A workstream's page in a web view. It keeps the drafts and Send; the app draws the bars and, when the
// hub's page asks for it, the composer.
// Every navigation goes through `decide`; the library's own allow-list is opened up because it
// would otherwise launch whatever it refuses, even for a frame.

import { assetsUrl, createStore, FILTER_KEY, type Reply, type ReplyState } from "@status-hub/core"
import { getRandomBytes } from "expo-crypto"
import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { useEffect, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { KeyboardStickyView, useKeyboardState } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { WebView } from "react-native-webview"
import { reply as bridgeReply } from "../../../../packages/contract/src/bridge.ts"
import { NativeComposer } from "../composer/NativeComposer.tsx"
import { SendSnack, useSendPill } from "../dashboard/SendSnack.tsx"
import { bootstrapScript, commandScript, receive, replyScript } from "../logic/bridge-host.ts"
import { filterScript, hideChrome, type Move, move } from "../logic/chrome.ts"
import { pageBottom } from "../logic/composer-layout.ts"
import { canOpenOutside, decide, isHubPage } from "../logic/links.ts"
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
  onHome: () => void
  onPage: (id: string) => void
}

export function PageView({ path, onHome, onPage }: Props) {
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
  const here = idOf(address) ?? null
  const pill = useSendPill(here)
  const snack = pill && <SendSnack pill={pill} here={here} />
  if (failed) {
    return <Problem message={failed} onRetry={() => setFailed(null)} onChange={change} />
  }
  const id = idOf(address)
  const go = (next: Move) => {
    if (next.to === "home") onHome()
    if (next.to === "page") onPage(next.id)
  }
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
        if (!top) return true
        const next = move(request.url, path)
        go(next)
        return next.to === "stay"
      }}
      // A new window for a page of the hub would be the web app: it goes the same native way.
      onOpenWindow={({ nativeEvent: { targetUrl } }) => {
        if (isHubPage(targetUrl, origin)) go(move(targetUrl, path))
        else openOutside(targetUrl)
      }}
      injectedJavaScriptBeforeContentLoaded={
        filterScript(hub.ports.storage.get(FILTER_KEY)) + hideChrome
      }
      onNavigationStateChange={(state) => setAddress(state.url)}
      onLoadStart={() => {
        connected.current?.detachPage()
        connected.current = null
      }}
      // A new secret for each load. A new document never learns an older one.
      onLoadEnd={() => {
        secret.current = newSecret()
        view.current?.injectJavaScript(bootstrapScript(secret.current, origin))
        view.current?.injectJavaScript(hideChrome)
      }}
      onMessage={async (event) => {
        const incoming = receive(event.nativeEvent, secret.current, origin)
        if (incoming.kind === "ignore") return
        let answer = incoming.kind === "answer" ? incoming.answer : null
        if (incoming.kind === "request") {
          const { request } = incoming
          // What concerns the composer goes to the workstream of the page that said it.
          const from = idOf(event.nativeEvent.url)
          if (request.type === "haptics.play" || request.type === "push.register") {
            answer = await perform(request)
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
      allowsLinkPreview={false}
      pullToRefreshEnabled
    />
  )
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
            {snack}
            <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
              <NativeComposer
                key={reply.workstream}
                reply={reply}
                assets={assetsUrl(origin, id ?? reply.workstream)}
                onHome={onHome}
                onPage={onPage}
              />
            </View>
          </View>
        </KeyboardStickyView>
      )}
      {/* Until the page speaks there is no composer to sit on. */}
      {!(reply && shown) && (
        <View pointerEvents="box-none" style={[styles.composer, { bottom: insets.bottom }]}>
          {snack}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  composer: { position: "absolute", left: 0, right: 0, bottom: 0 },
  hidden: { display: "none" },
})
