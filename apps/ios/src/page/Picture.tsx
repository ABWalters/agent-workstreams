// Pictures, authored SVG and the hub's diagrams. A tap opens one full screen, where it zooms.
import type { PageNode } from "@threadwrangler/contract"
import { flattenSvg, svgSize } from "@threadwrangler/core"
import { type ReactNode, useEffect, useMemo, useState } from "react"
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { SvgXml } from "react-native-svg"
import { SvgCss } from "react-native-svg/css"
import { useHubSource } from "../ui/HubImage.tsx"
import { IconButton, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { mono, type } from "./text.ts"

type Size = { width: number; height: number }

// The web's Diagram.css: Pele's theme variables mapped to the design's colours.
const PELE = {
  "--pele-bg": color.background,
  "--pele-fg": color.foreground,
  "--pele-fg-on-light": color.foreground,
  "--pele-fg-on-dark": color.background,
  "--pele-muted": color.mutedForeground,
  "--pele-line": color.mutedForeground,
  "--pele-surface": color.background,
  "--pele-surface-alt": color.muted,
  "--pele-border": color.borderStrong,
  "--pele-accent": color.agent,
  "--pele-critical": color.destructive,
  "--pele-error": color.destructive,
  "--pele-font": font.sans,
  "--pele-font-mono": mono,
}
const THEME = { vars: PELE, font: font.sans, medium: font.medium }

const scaled = (size: Size, width: number): Size => ({
  width,
  height: (width * size.height) / size.width,
})

function Zoom(props: {
  label: string
  size: Size
  children: (size: Size) => ReactNode
  style?: object
}) {
  const [open, setOpen] = useState(false)
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={props.label}
        onPress={() => setOpen(true)}
        style={props.style}
      >
        {props.children(props.size)}
      </Pressable>
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={[styles.zoom, { paddingTop: insets.top }]}>
          <View style={styles.close}>
            <IconButton icon="xmark" label="Close" onPress={() => setOpen(false)} />
          </View>
          <ScrollView maximumZoomScale={6} centerContent contentContainerStyle={styles.zoomed}>
            {props.children(scaled(props.size, screen.width))}
          </ScrollView>
        </View>
      </Modal>
    </>
  )
}

const SHRINKS = 400

// A drawing fits the width it has; a diagram keeps its size and scrolls, so its text stays readable.
function Drawing(props: {
  xml: string
  label: string
  css?: boolean
  natural?: boolean
  // The same drawing laid out for a phone, used where `xml` is wider than the space.
  narrow?: string
}) {
  const [width, setWidth] = useState(0)
  const wide = svgSize(props.xml) ?? { width: 320, height: 240 }
  // On a phone a diagram sits on the page with no frame, as on the web.
  const phone = useWindowDimensions().width < 600
  const fit = !!props.narrow && width > 0 && wide.width > width
  const xml = fit ? (props.narrow ?? props.xml) : props.xml
  const size = fit ? (svgSize(xml) ?? wide) : wide
  // A fitted drawing scales down the last few points; anything much wider scrolls.
  const natural = props.natural && !(fit && size.width <= SHRINKS)
  const shown = scaled(size, natural ? size.width : Math.min(size.width, width || size.width))
  const Xml = props.css ? SvgCss : SvgXml
  const zoom = (
    <Zoom label={props.label} size={shown}>
      {(s) => <Xml xml={xml} width={s.width} height={s.height} />}
    </Zoom>
  )
  return (
    <View
      style={[styles.box, (fit || (props.natural && phone)) && styles.bare]}
      // The width inside the frame, whether or not the frame is drawn.
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 26)}
    >
      {natural ? (
        <ScrollView horizontal contentContainerStyle={styles.centred}>
          {zoom}
        </ScrollView>
      ) : (
        zoom
      )}
    </View>
  )
}

export function Diagram({ node }: { node: Extract<PageNode, { type: "mermaid" }> }) {
  const [xml, narrow] = useMemo(
    () => [
      node.svg ? flattenSvg(node.svg, THEME) : "",
      node.narrow ? flattenSvg(node.narrow, THEME) : "",
    ],
    [node.svg, node.narrow],
  )
  if (!xml) {
    return (
      <View style={styles.box}>
        <T selectable style={type.code}>
          {node.value}
        </T>
        <T style={[type.small, type.muted]}>
          Diagram couldn't render. The source is shown instead.
        </T>
      </View>
    )
  }
  return <Drawing xml={xml ?? ""} {...(narrow ? { narrow } : {})} label="Diagram" natural />
}

// `vector` marks an SVG whose address does not say so.
export function Picture(props: { uri?: string; svg?: string; alt?: string; vector?: boolean }) {
  const { uri, svg, alt } = props
  if (svg) return <Drawing xml={svg} label={alt ?? "Picture"} css />
  if (!uri) return <Missing alt={alt} />
  return props.vector || uri.endsWith(".svg") ? (
    <Stored uri={uri} alt={alt} />
  ) : (
    <Photo uri={uri} alt={alt} />
  )
}

function Missing({ alt }: { alt: string | undefined }) {
  return <T style={[type.small, type.muted]}>Image: {alt ?? "not shown"}</T>
}

function Stored({ uri, alt }: { uri: string; alt: string | undefined }) {
  const [xml, setXml] = useState<string | null>(null)
  const source = useHubSource(uri)
  useEffect(() => {
    if (!source) return
    let live = true
    fetch(source.uri, source.headers ? { headers: source.headers } : {})
      .then((r) => (r.ok ? r.text() : ""))
      .catch(() => "")
      .then((text) => live && setXml(text))
    return () => {
      live = false
    }
  }, [source])
  if (xml === null) return <View style={styles.box} />
  return xml ? <Drawing xml={xml} label={alt ?? "Picture"} css /> : <Missing alt={alt} />
}

function Photo({ uri, alt }: { uri: string; alt: string | undefined }) {
  const [size, setSize] = useState<Size | null>(null)
  const [failed, setFailed] = useState(false)
  const [width, setWidth] = useState(0)
  const source = useHubSource(uri)
  useEffect(() => {
    if (!source) return
    Image.getSizeWithHeaders(source.uri, source.headers ?? {}).then(
      (s) => setSize(s),
      () => setFailed(true),
    )
  }, [source])
  if (failed) return <Missing alt={alt} />
  const shown = size && width > 0 ? scaled(size, Math.min(size.width, width)) : null
  return (
    <View style={styles.photo} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {shown && (
        <Zoom label={alt ?? "Picture"} size={shown} style={styles.frame}>
          {(s) => <Image source={source} style={s} />}
        </Zoom>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    marginVertical: 8,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  centred: { flexGrow: 1, justifyContent: "center" },
  bare: { borderWidth: 0, padding: 0, marginHorizontal: 0 },
  photo: { marginVertical: 8, minHeight: 40 },
  frame: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    overflow: "hidden",
  },
  zoom: { flex: 1, backgroundColor: color.background },
  close: { alignItems: "flex-end", paddingHorizontal: 12 },
  zoomed: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
})
