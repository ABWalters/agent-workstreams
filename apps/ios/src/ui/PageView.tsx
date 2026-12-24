// A workstream's page in a web view. It keeps the drafts and Send; the app draws the bars and, when the
// hub's page asks for it, the composer.
// Every navigation goes through `decide`; the library's own allow-list is opened up because it
// would otherwise launch whatever it refuses, even for a frame.

import { reply as bridgeReply } from "@status-hub/contract"
import {
  assetsUrl,
  type CommentCardState,
  createOpening,
  createStore,
  FILTER_KEY,
  type Reply,
  type ReplyState,
} from "@status-hub/core"
import { getRandomBytes } from "expo-crypto"
import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { useCallback, useEffect, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { KeyboardStickyView, useKeyboardState } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { WebView } from "react-native-webview"
import { CommentCard } from "../composer/CommentCard.tsx"
import { NativeComposer } from "../composer/NativeComposer.tsx"
import { SendSnack, useSendPill } from "../dashboard/SendSnack.tsx"
import { bootstrapScript, commandScript, receive, replyScript } from "../logic/bridge-host.ts"
import {
  filterScript,
  hideChrome,
  isReading,
  type Move,
  move,
  shellLoader,
} from "../logic/chrome.ts"
import { pageBottom } from "../logic/composer-layout.ts"
import { canOpenOutside, decide, isHubPage } from "../logic/links.ts"
import { perform } from "../native/actions.ts"
import { useHub, useStore } from "./hub.tsx"
import { PageLoader } from "./PageLoader.tsx"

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

// NSURLErrorNotConnectedToInternet.
const OFFLINE = -1009
// The app has no way to hear that the connection is back, so it tries again.
const OFFLINE_RETRY_MS = 5000

const noCard = createStore<CommentCardState>({
  box: null,
  text: "",
  images: [],
  uploads: [],
  problem: null,
  undo: null,
})

// The selection menu over the page. Setting it replaces the system's own, so Copy is here too.
const MENU = [
  { key: "comment", label: "Comment" },
  { key: "quote", label: "Quote in reply" },
  { key: "copy", label: "Copy" },
]

type Props = {
  path: string
  // What Home calls this workstream, for the loader.
  title?: string
  onHome: () => void
  onPage: (id: string) => void
  // The page's file reader opened or closed.
  onReading?: (reading: boolean) => void
}

export function PageView({ path, title, onHome, onPage, onReading }: Props) {
  const hub = useHub()
  const { origin, change } = hub
  const view = useRef<WebView<object>>(null)
  const secret = useRef<string | null>(null)
  // The first opening, until the page speaks. A new attempt is a new web view.
  const offline = useRef(false)
  const [opening] = useState(() => createOpening({ offline: () => offline.current }))
  const state = useStore(opening)
  const [attempt, setAttempt] = useState(0)
  const [covered, setCovered] = useState(true)
  const uncover = useCallback(() => setCovered(false), [])
  useEffect(() => {
    opening.begin()
    return opening.dispose
  }, [opening])
  const retry = useCallback(() => {
    secret.current = null
    setAttempt((n) => n + 1)
    opening.retry()
  }, [opening])
  useEffect(() => {
    if (state.phase !== "offline") return
    const timer = setTimeout(retry, OFFLINE_RETRY_MS)
    return () => clearTimeout(timer)
  }, [state.phase, retry])
  const fail = (noNetwork = false) => {
    offline.current = noNetwork
    connected.current?.detachPage()
    connected.current = null
    setCovered(true)
    opening.fail()
  }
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
  // The comment box takes the composer's place while the page asks for one.
  const box = useStore(reply?.card ?? noCard).box
  const pick = (key: string) => {
    // Run in the page: the copy counts as the user's own act there, on any hub.
    if (key === "copy") view.current?.injectJavaScript('document.execCommand("copy"); true;')
    if (key === "comment" || key === "quote") {
      const command = { type: "selection", action: key } as const
      view.current?.injectJavaScript(commandScript(command, origin))
    }
  }
  const here = idOf(address) ?? null
  const pill = useSendPill(here)
  const snack = pill && <SendSnack pill={pill} here={here} />
  const id = idOf(address)
  const reading = isReading(address)
  useEffect(() => onReading?.(reading), [reading, onReading])
  const go = (next: Move) => {
    if (next.to === "home") onHome()
    if (next.to === "page") onPage(next.id)
  }
  const page = (
    <WebView<object>
      key={attempt}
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
        filterScript(hub.ports.storage.get(FILTER_KEY)) + hideChrome + shellLoader
      }
      onNavigationStateChange={(state) => setAddress(state.url)}
      allowsBackForwardNavigationGestures={reading}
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
            if (request.type === "page.failed") fail()
            else {
              if (request.type === "page.state") opening.arrived()
              connect(from).receive(request)
            }
            answer = bridgeReply(request.id, "ok")
          }
        }
        if (!answer) return
        view.current?.injectJavaScript(replyScript(answer, origin))
      }}
      onError={(event) => fail(event.nativeEvent.code === OFFLINE)}
      // An error page (a proxy's 502, a refused Host) has no way to change the hub. iOS reports
      // the main frame only.
      onHttpError={() => fail()}
      onContentProcessDidTerminate={() => view.current?.reload()}
      contentInsetAdjustmentBehavior="never"
      menuItems={MENU}
      onCustomMenuSelection={(event) => pick(event.nativeEvent.key)}
      // iOS form bar (previous/next/done) over the keyboard: the page draws its own composer.
      hideKeyboardAccessoryView
      mediaCapturePermissionGrantType="grantIfSameHostElseDeny"
      allowsInlineMediaPlayback
      allowsLinkPreview={false}
      pullToRefreshEnabled
    />
  )
  const open = !!box || (!!shown && !shown.hidden)
  const bottom = pageBottom({ composer: open ? height : null, keyboard, safe: insets.bottom })
  return (
    <View style={styles.page}>
      {/* Without the app's bar the reader has to start below the status bar. */}
      <View style={[styles.page, { marginBottom: bottom, paddingTop: reading ? insets.top : 0 }]}>
        {page}
        {covered && (
          <PageLoader
            id={id ?? path}
            title={title}
            opening={state}
            onRetry={retry}
            onChange={() => void change()}
            onGone={uncover}
          />
        )}
      </View>
      {reply && shown && (
        <KeyboardStickyView
          style={[styles.composer, shown.hidden && !box && styles.hidden]}
          offset={{ opened: insets.bottom }}
        >
          <View style={{ paddingBottom: insets.bottom }}>
            {snack}
            <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
              {box ? (
                <CommentCard
                  key={box.key}
                  card={reply.card}
                  assets={assetsUrl(origin, id ?? reply.workstream)}
                />
              ) : (
                <NativeComposer
                  key={reply.workstream}
                  reply={reply}
                  assets={assetsUrl(origin, id ?? reply.workstream)}
                  onHome={onHome}
                  onPage={onPage}
                />
              )}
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
