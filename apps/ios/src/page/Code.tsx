// A fenced code block: numbered lines that scroll sideways, long blocks folded to their first
// lines. A shell block is a terminal: prompts in place of numbers, and Share takes the commands.
import { codeAnchor, type PageNode, type Tok } from "@threadwrangler/contract"
import { isShell, lineText, readShell, withoutPrompt } from "@threadwrangler/core"
import { type ReactNode, useRef, useState } from "react"
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewInstance } from "react-native"
import { copyText } from "../ui/copy.ts"
import { useHub } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { useNotes } from "./notes-context.ts"
import { mono, type } from "./text.ts"

const FOLD_OVER = 400
const FOLD_SHOWS = 20

export const LIGHT = {
  back: color.background,
  bar: color.muted,
  ink: color.foreground,
  dim: color.mutedForeground,
  border: color.border,
  kw: color.agentInk,
  str: color.active,
  num: color.destructive,
}
export const TERMINAL: typeof LIGHT = {
  back: "#1c1a17",
  bar: "#282521",
  ink: "#eeebe6",
  dim: "#a8a39c",
  border: "#282521",
  kw: "#a9bcf5",
  str: "#9cd3ae",
  num: "#edad86",
}

export function Toks({ toks, theme = LIGHT }: { toks: Tok[]; theme?: typeof LIGHT }) {
  return toks.map((t, i) => {
    if (typeof t === "string") return t
    const ink = { kw: theme.kw, str: theme.str, num: theme.num, cm: theme.dim }[t[0]]
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: a line's tokens keep their places
      <Text key={i} style={[ink ? { color: ink } : null, t[0] === "cm" && styles.comment]}>
        {t[1]}
      </Text>
    )
  })
}

export function Frame(props: {
  title: string
  note?: string | undefined
  // What the Copy button takes.
  copy: () => string
  theme?: typeof LIGHT
  children: ReactNode
}) {
  const theme = props.theme ?? LIGHT
  const { notices } = useHub()
  return (
    <View style={[styles.frame, { backgroundColor: theme.back, borderColor: theme.border }]}>
      <View style={[styles.head, { backgroundColor: theme.bar }]}>
        <T numberOfLines={1} style={[type.caption, styles.grow, { color: theme.ink }]}>
          {props.title}
        </T>
        {props.note ? <T style={[type.caption, { color: theme.dim }]}>{props.note}</T> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy"
          hitSlop={10}
          onPress={() => void copyText(props.copy(), notices)}
        >
          <Icon name="doc.on.doc" size={14} tint={theme.dim} />
        </Pressable>
      </View>
      {props.children}
    </View>
  )
}

// A line's number: a tap comments on that line.
export function LineNumber(props: {
  anchor: string
  text: string
  label: string
  children: ReactNode
}) {
  const notes = useNotes()
  const { page, reveal } = usePage()
  const ref = useRef<ViewInstance>(null)
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      disabled={!notes || notes.readOnly}
      hitSlop={{ left: 12, top: 3, bottom: 3 }}
      onPress={() => {
        if (ref.current) reveal(ref.current)
        if (notes) page.comments.start(notes.block, props.text.slice(0, 500), props.anchor)
      }}
    >
      <Text style={styles.gutter}>{props.children}</Text>
    </Pressable>
  )
}

export function CodeBlock({ node }: { node: Extract<PageNode, { type: "codeBlock" }> }) {
  const [all, setAll] = useState(node.lines.length <= FOLD_OVER)
  const shown = all ? node.lines : node.lines.slice(0, FOLD_SHOWS)
  const shell = isShell(node.lang) ? readShell(node.lang, node.lines.map(lineText)) : undefined
  const theme = shell ? TERMINAL : LIGHT
  const hl = new Set(node.hl)
  const notes = useNotes()
  return (
    <Frame
      title={node.title ?? (node.lang || "text")}
      note={node.title ? node.lang : undefined}
      theme={theme}
      copy={() => shell?.copy || node.lines.map(lineText).join("\n")}
    >
      <ScrollView horizontal contentContainerStyle={styles.scroll}>
        <View style={styles.grow}>
          {shown.map((toks, i) => {
            const no = node.start + i
            const line = shell?.lines[i]
            const gutter = line ? (line.kind === "cmd" ? "$" : " ") : String(no)
            const quiet = line?.kind === "out" || line?.kind === "comment"
            return (
              <View
                key={no}
                style={[
                  styles.row,
                  hl.has(no) && styles.marked,
                  notes?.commented.has(codeAnchor(node.n, no)) && styles.commented,
                ]}
              >
                <LineNumber
                  anchor={codeAnchor(node.n, no)}
                  text={lineText(toks)}
                  label={`Comment on line ${no}`}
                >
                  {gutter}
                </LineNumber>
                <Text selectable style={[styles.code, { color: quiet ? theme.dim : theme.ink }]}>
                  <Toks toks={line ? withoutPrompt(toks, line.skip) : toks} theme={theme} />
                </Text>
              </View>
            )
          })}
        </View>
      </ScrollView>
      {!all && (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={styles.more}>
          <T style={[type.caption, { color: theme.kw }]}>Show all {node.lines.length} lines</T>
        </Pressable>
      )}
    </Frame>
  )
}

export const styles = StyleSheet.create({
  frame: { marginVertical: 8, borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  grow: { flex: 1 },
  scroll: { paddingVertical: 6, minWidth: "100%" },
  row: { flexDirection: "row", minHeight: 20 },
  marked: { backgroundColor: "rgba(74,83,196,0.13)" },
  gutter: {
    width: 40,
    paddingRight: 10,
    textAlign: "right",
    fontFamily: mono,
    fontSize: 12,
    lineHeight: 20,
    color: color.mutedForeground,
  },
  code: { fontFamily: mono, fontSize: 13, lineHeight: 20, paddingRight: 14 },
  comment: { fontStyle: "italic" },
  commented: { borderLeftWidth: 3, borderLeftColor: color.agent },
  more: { minHeight: 36, alignItems: "center", justifyContent: "center" },
})
