// A thread's page drawn by the app, over the core's page controller, with the same composer,
// Send and Undo as under the web page.
import type { Thread } from "@threadwrangler/contract"
import {
  assetsUrl,
  createPage,
  dropNoticeText,
  nextInQueue,
  type PageHead,
  pageHead,
  threadKey,
} from "@threadwrangler/core"
import * as Linking from "expo-linking"
import { useFocusEffect } from "expo-router"
import * as WebBrowser from "expo-web-browser"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AccessibilityInfo,
  RefreshControl,
  StyleSheet,
  View,
  type ViewInstance,
} from "react-native"
import { useKeyboardState } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { SendSnack, useSendPill } from "../dashboard/SendSnack.tsx"
import { dockHasKeyboard, pageBottom } from "../logic/composer-layout.ts"
import { ComposerDock, useCommentBox } from "../ui/ComposerDock.tsx"
import { useHub, useStore } from "../ui/hub.tsx"
import { type KeyboardScroll, KeyboardScrollView } from "../ui/KeyboardScrollView.tsx"
import { PageLoader } from "../ui/PageLoader.tsx"
import { useServersHome } from "../ui/servers.tsx"
import { ArchiveBody } from "./ArchiveBody.tsx"
import { ChangesPill } from "./ChangesPill.tsx"
import { Page } from "./context.ts"
import { follow } from "./links.ts"
import { PageBody } from "./PageBody.tsx"
import { Reader } from "./Reader.tsx"
import { useReading } from "./use-reading.ts"

// What the bar above the page shows, and what its menu acts on. The thread is the loaded page's own:
// Home's lists leave out what its session filter hides.
export type Head = PageHead & { thread: Thread; openEarlier: () => void }

type Props = {
  id: string
  title?: string
  onHome: () => void
  // `server` is given for a thread on another one.
  onPage: (id: string, server?: string) => void
  // Given where the app has a bar to hide while a file is read.
  onReading?: (reading: boolean) => void
  onHead?: (head: Head | null) => void
}

export function NativeThread({ id, title, onHome, onPage, onReading, onHead }: Props) {
  const hub = useHub()
  const reply = hub.reply(id)
  const page = useMemo(
    () =>
      createPage({
        thread: id,
        ports: hub.ports,
        reply: hub.reply(id),
        onDropped: (count) => hub.notices.notify({ text: dropNoticeText(count) }),
      }),
    [hub, id],
  )
  useEffect(() => page.start(), [page])
  const snapshot = useStore(page)
  const opening = useStore(page.opening)
  const queue = useServersHome()
  const key = threadKey(hub.origin, id)
  useEffect(() => page.setNext(nextInQueue(queue, key)), [page, queue, key])
  const shown = useStore(reply).page
  const box = useCommentBox(reply)
  const keyboard = useKeyboardState((k) => (k.isVisible ? k.height : 0))
  const insets = useSafeAreaInsets()
  const [height, setHeight] = useState(0)
  const [covered, setCovered] = useState(true)
  const uncover = useCallback(() => setCovered(false), [])
  const sent = useSendPill(id)

  // A jump follows its block while the page still moves (folds open above it), until a drag.
  const scroll = useRef<KeyboardScroll>(null)
  // A place is measured from the page's top, or from the block it sits in.
  const places = useRef(new Map<string, { y: number; parent?: string }>())
  const position = useCallback((id: string): number | undefined => {
    const place = places.current.get(id)
    if (!place || place.parent === undefined) return place?.y
    const parent = places.current.get(place.parent)
    return parent && parent.y + place.y
  }, [])
  const wanted = useRef<string | null>(null)
  const go = useCallback(() => {
    const y = wanted.current === null ? undefined : position(wanted.current)
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true })
  }, [position])
  const onPlace = useCallback(
    (id: string, y: number, parent?: string) => {
      places.current.set(id, { y, ...(parent === undefined ? {} : { parent }) })
      const at = wanted.current
      if (at !== null && (id === at || id === places.current.get(at)?.parent)) go()
    },
    [go],
  )
  const { jump } = snapshot
  useEffect(() => {
    wanted.current = jump && !jump.anchor ? jump.block : null
    go()
  }, [jump, go])

  const attached = snapshot.view?.files ?? []
  const file = snapshot.file
  const reading = !!file
  useEffect(() => {
    onReading?.(reading)
    return () => onReading?.(false)
  }, [reading, onReading])
  const link = (url: string, from?: string) => {
    const target = follow(url, hub.origin, id, attached, from)
    if (target.to === "file") page.openFile(target.id)
    else if (target.to === "anchor") page.showAnchor(target.id)
    else if (target.to === "home") onHome()
    else if (target.to === "page") onPage(target.id)
    else if (target.to === "outside") {
      const open = target.url.startsWith("mailto:") ? Linking.openURL : WebBrowser.openBrowserAsync
      open(target.url).catch(() => {})
    }
  }
  const asset = useCallback(
    (name: string) => `${assetsUrl(hub.origin, id)}/${encodeURIComponent(name)}`,
    [hub, id],
  )
  // A field of the page has the keyboard: the composer is away and the list makes room itself.
  const typing = !!shown?.hidden && !box
  const open = !!box || (!!shown && !shown.hidden)
  // In the composer or the comment box, the page ends above them; else its lists make the room.
  const [dockFocused, setDockFocused] = useState(false)
  const docked = dockHasKeyboard({ focused: dockFocused, typing, keyboard })
  const bottom = pageBottom({
    composer: open ? height : null,
    keyboard: docked ? keyboard : 0,
    safe: insets.bottom,
  })
  // What was tapped stays above the comment box, once the box and the keyboard are up.
  const frame = useRef<ViewInstance>(null)
  const tapped = useRef<ViewInstance | null>(null)
  const offset = useRef(0)
  // An open file has its own scroll, over the page's, which keeps its place.
  const fileScroll = useRef<KeyboardScroll>(null)
  const fileOffset = useRef(0)
  const fileId = file?.id
  // biome-ignore lint/correctness/useExhaustiveDependencies: each file starts at its top
  useEffect(() => {
    fileOffset.current = 0
  }, [fileId])
  const inFile = useRef(false)
  inFile.current = reading
  // Scrolls what is showing (the page, or the open file) to something in it.
  const bring = useCallback((target: ViewInstance | null) => {
    const [list, at] = inFile.current ? [fileScroll, fileOffset] : [scroll, offset]
    target?.measureInWindow((_x, y) => {
      frame.current?.measureInWindow((_fx, top) => {
        list.current?.scrollTo({ y: Math.max(0, at.current + y - top - 120), animated: true })
      })
    })
  }, [])
  const anchors = useRef(new Map<string, ViewInstance>())
  const place = useCallback((id: string, view: ViewInstance | null) => {
    if (view) anchors.current.set(id, view)
    else anchors.current.delete(id)
  }, [])
  const reveal = useCallback((target: ViewInstance | null) => {
    tapped.current = target
  }, [])
  // Coming from the composer, the page's field took the keyboard while its list stood still.
  useEffect(() => {
    if (docked) return
    const list = inFile.current ? fileScroll : scroll
    list.current?.assureFocusedInputVisible()
  }, [docked])
  const boxKey = box?.key
  useEffect(() => {
    if (!boxKey || bottom === 0) return
    const later = setTimeout(() => {
      tapped.current?.measureInWindow((_x, y, _w, height) => {
        frame.current?.measureInWindow((_fx, top, _fw, tall) => {
          const over = y + height - (top + tall - 8)
          const [list, at] = fileId ? [fileScroll, fileOffset] : [scroll, offset]
          if (over > 0) list.current?.scrollTo({ y: at.current + over, animated: true })
        })
      })
    }, 350)
    return () => clearTimeout(later)
  }, [boxKey, bottom, fileId])
  // An earlier version of the page, read in place of it.
  const [archive, setArchive] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const head = snapshot.view && pageHead(snapshot.view, snapshot.sends)
  const thread = snapshot.view?.thread
  const said = JSON.stringify([head, thread?.snoozed, thread?.archived])
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when what it says changes
  useEffect(() => {
    const earlier = head?.earlier?.id
    const openEarlier = () => setArchive(earlier ?? null)
    onHead?.(head && thread ? { ...head, thread, openEarlier } : null)
  }, [said, onHead])
  useEffect(() => () => onHead?.(null), [onHead])
  // A link to a heading: once what was closed around it is drawn.
  useEffect(() => {
    const id = jump?.anchor
    if (!id) return
    const later = setTimeout(() => bring(anchors.current.get(id) ?? null), 120)
    return () => clearTimeout(later)
  }, [jump, bring])
  const [screenReader, setScreenReader] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader)
    const heard = AccessibilityInfo.addEventListener("screenReaderChanged", setScreenReader)
    return () => heard.remove()
  }, [])
  const [focused, setFocused] = useState(true)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, []),
  )
  const watch = useReading(
    page,
    frame,
    !focused || covered || listOpen || !!box || !!archive || reading,
  )
  // The first unread change below the top of the screen, else the first of all.
  const next = () => {
    const at = snapshot.changes.unread
      .flatMap((m) => {
        const y = position(m.id)
        return y === undefined ? [] : [{ id: m.id, y }]
      })
      .sort((a, b) => a.y - b.y)
    const target = at.find((c) => c.y > offset.current + 110) ?? at[0]
    if (target) page.show(target.id)
  }
  return (
    <Page.Provider
      value={{
        page,
        snapshot,
        link,
        look: { files: attached, base: "" },
        openFile: page.openFile,
        origin: hub.origin,
        asset,
        sizes: snapshot.view?.sizes,
        place,
        reveal,
        screenReader,
        watch,
      }}
    >
      <View style={styles.page}>
        <View
          ref={frame}
          collapsable={false}
          style={[styles.page, { marginBottom: typing ? 0 : bottom }]}
        >
          <KeyboardScrollView
            ref={scroll}
            enabled={!docked}
            scrollEventThrottle={32}
            onScroll={(e) => {
              offset.current = e.nativeEvent.contentOffset.y
            }}
            onScrollBeginDrag={() => {
              wanted.current = null
            }}
            contentContainerStyle={styles.content}
            accessibilityElementsHidden={reading}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            refreshControl={
              <RefreshControl refreshing={false} onRefresh={() => void page.refresh()} />
            }
          >
            {archive ? (
              <ArchiveBody id={archive} onBack={() => setArchive(null)} />
            ) : (
              <PageBody snapshot={snapshot} onPlace={onPlace} />
            )}
          </KeyboardScrollView>
          {!archive && !reading && !box && keyboard === 0 && (
            <ChangesPill snapshot={snapshot} open={listOpen} onOpen={setListOpen} onNext={next} />
          )}
          {file && (
            <Reader
              open={file}
              top={onReading ? insets.top : 0}
              scroll={fileScroll}
              docked={docked}
              onScroll={(y) => {
                fileOffset.current = y
              }}
              bring={bring}
            />
          )}
          {covered && (
            <PageLoader
              id={id}
              title={title}
              opening={opening}
              onRetry={page.retryOpening}
              onChange={() => void hub.change()}
              onGone={uncover}
            />
          )}
        </View>
        <ComposerDock
          reply={reply}
          shown={shown}
          snack={sent && <SendSnack {...sent} />}
          onHeight={setHeight}
          onFocusChange={setDockFocused}
          onHome={onHome}
          onPage={onPage}
        />
      </View>
    </Page.Provider>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, maxWidth: 720, width: "100%", alignSelf: "center" },
})
