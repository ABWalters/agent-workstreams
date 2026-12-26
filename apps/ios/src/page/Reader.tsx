// The full-screen reader: one attached file over the page, above the composer, whose Send takes its
// comments. Markdown and text are drawn as a block of the page, so comments, sections and change
// marks work as there.
import type { FileDetail, FileEntry } from "@threadwrangler/contract"
import {
  clock,
  FILE_KIND,
  fileMark,
  fileNotice,
  lookupIn,
  type OpenFile,
} from "@threadwrangler/core"
import * as WebBrowser from "expo-web-browser"
import { type Ref, useState } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { type KeyboardScroll, KeyboardScrollView } from "../ui/KeyboardScrollView.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { Page, type PageContext, usePage } from "./context.ts"
import { FileRows } from "./FileRows.tsx"
import { MarkedBlock } from "./Marked.tsx"
import { Picture } from "./Picture.tsx"
import { mono, type } from "./text.ts"

type Props = {
  open: OpenFile
  // Space for the status bar, where the app hides its own bar for the reader.
  top: number
  scroll: Ref<KeyboardScroll>
  onScroll: (y: number) => void
  bring: NonNullable<PageContext["bring"]>
  // The composer or the comment box has the keyboard.
  docked: boolean
}

export function Reader({ open, top, scroll, onScroll, bring, docked }: Props) {
  const outer = usePage()
  const { page, snapshot } = outer
  const files = snapshot.view?.files ?? []
  const file = open.detail?.file ?? files.find((f) => f.id === open.id)
  const [list, setList] = useState(false)
  const path = file?.path ?? ""
  // Links inside a file are written from its own folder.
  const context: PageContext = {
    ...outer,
    bring,
    look: lookupIn(files, path),
    link: (url) => outer.link(url, path),
  }
  return (
    <Page.Provider value={context}>
      <View style={[styles.reader, { paddingTop: top }]}>
        <View style={styles.bar}>
          <Tool icon="xmark" label="Close the file" onPress={page.closeFile} />
          <T numberOfLines={1} style={[type.strong, styles.grow]}>
            {file?.title}
          </T>
          <Tool icon="doc.on.doc" label="All files" onPress={() => setList(true)} />
        </View>
        <KeyboardScrollView
          key={open.id}
          ref={scroll}
          enabled={!docked}
          scrollEventThrottle={32}
          onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
          contentContainerStyle={styles.doc}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {file ? <About file={file} /> : <T style={[type.body, type.muted]}>No such file.</T>}
          {open.missing && (
            <T style={[type.body, type.muted, styles.missing]}>The file could not be loaded.</T>
          )}
          {!open.detail && !open.missing && file && (
            <T style={[type.small, type.muted, styles.missing]}>Loading…</T>
          )}
          {open.detail && <Body detail={open.detail} />}
        </KeyboardScrollView>
        {list && (
          <View style={styles.over}>
            <Pressable
              accessibilityLabel="Close the list"
              onPress={() => setList(false)}
              style={styles.shade}
            />
            <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetIn}>
              <T accessibilityRole="header" style={type.heading}>
                Files
              </T>
              <FileRows
                files={files}
                onOpen={(id) => {
                  setList(false)
                  page.openFile(id)
                }}
              />
            </ScrollView>
          </View>
        )}
      </View>
    </Page.Provider>
  )
}

function About({ file }: { file: FileEntry }) {
  const notice = fileNotice(file)
  const readOnly = file.format !== "markdown" || file.state === "deleted"
  return (
    <>
      <View style={styles.meta}>
        <T style={[type.caption, type.muted]}>{FILE_KIND[file.kind]}</T>
        {file.state === "ok" && (
          <T style={[type.caption, type.muted]}>Updated {clock(file.changedAt)}</T>
        )}
        {readOnly && <T style={[type.caption, type.muted]}>Read only</T>}
        <T style={[type.caption, type.muted, styles.path]}>{file.path}</T>
      </View>
      {notice && (
        <View accessibilityLiveRegion="polite" style={styles.notice}>
          <T style={type.small}>
            <T style={[type.small, type.bold]}>{notice.head}</T> {notice.rest}
          </T>
        </View>
      )}
    </>
  )
}

function Body({ detail }: { detail: FileDetail }) {
  const { page, snapshot, origin } = usePage()
  const { file, block } = detail
  const raw = `${origin}/api/threads/${encodeURIComponent(page.thread)}/files/${encodeURIComponent(file.id)}/raw?v=${file.version}`
  if (block) {
    // Why the hub refused a comment on this file.
    const error = snapshot.problems.blocks[file.id]
    return (
      <View style={styles.block}>
        <MarkedBlock
          block={block}
          {...(error ? { error } : {})}
          mark={fileMark(detail) ?? null}
          readOnly={file.format !== "markdown" || file.state === "deleted"}
        />
      </View>
    )
  }
  if (file.format === "pdf") {
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() => void WebBrowser.openBrowserAsync(raw).catch(() => {})}
        style={styles.pdf}
      >
        <T style={[type.body, type.link]}>Open the PDF</T>
      </Pressable>
    )
  }
  return <Picture uri={raw} alt={file.title} vector={file.path.toLowerCase().endsWith(".svg")} />
}

function Tool(props: { icon: "xmark" | "doc.on.doc"; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      style={styles.tool}
    >
      <Icon name={props.icon} size={18} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  reader: { ...StyleSheet.absoluteFill, backgroundColor: color.background },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 56,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  tool: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  grow: { flex: 1 },
  doc: { padding: 16, paddingBottom: 40, maxWidth: 736, width: "100%", alignSelf: "center" },
  meta: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  path: { fontFamily: mono, flexShrink: 1 },
  notice: { marginTop: 12, padding: 12, borderRadius: 8, backgroundColor: color.muted },
  missing: { marginTop: 24 },
  block: { marginTop: 16 },
  pdf: { marginTop: 24, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  over: { ...StyleSheet.absoluteFill, justifyContent: "flex-end" },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.3)" },
  sheet: {
    flexGrow: 0,
    maxHeight: "75%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: color.background,
  },
  sheetIn: { padding: 16 },
})
