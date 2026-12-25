// A unified diff: one section per file with its counts, shut when large, paired lines with word
// marks.
import {
  type DiffFileView,
  type DiffRowView,
  diffAnchor,
  type PageNode,
} from "@threadwrangler/contract"
import { type DiffRun, diffMarks, diffStartsOpen, lineText } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { styles as code, Frame, LineNumber, Toks } from "./Code.tsx"
import { useNotes } from "./notes-context.ts"
import { mono, type } from "./text.ts"

export function DiffBlock({ node }: { node: Extract<PageNode, { type: "diffBlock" }> }) {
  const notes = useNotes()
  const adds = node.files.reduce((n, f) => n + f.adds, 0)
  const dels = node.files.reduce((n, f) => n + f.dels, 0)
  const count = `${node.files.length} ${node.files.length === 1 ? "file" : "files"}`
  return (
    <Frame
      title={node.title ?? "Diff"}
      note={`${count} +${adds} −${dels}`}
      copy={() => node.files.map(plain).join("\n")}
    >
      {node.files.map((file) => (
        <File
          key={file.path}
          file={file}
          n={node.n}
          start={diffStartsOpen(file, node.fold, node.n, notes?.commented)}
        />
      ))}
    </Frame>
  )
}

const SIGN = { a: "+", d: "−", c: " ", m: " " }

// The changed lines as text, for the share sheet.
const plain = (file: DiffFileView) =>
  [
    file.path,
    ...file.hunks.flatMap((h) => [h.header, ...h.rows.map((r) => SIGN[r.k] + lineText(r.x))]),
  ].join("\n")

function File({ file, n, start }: { file: DiffFileView; n: number; start: boolean }) {
  const [open, setOpen] = useState(start)
  const tag = file.status === "renamed" ? `renamed from ${file.oldPath}` : file.status
  return (
    <View style={styles.file}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <Icon name={open ? "chevron.down" : "chevron.right"} size={11} />
        <T numberOfLines={1} ellipsizeMode="head" style={[type.caption, code.grow]}>
          {file.path}
        </T>
        {tag !== "modified" && <T style={[type.caption, type.muted]}>{tag}</T>}
        <T style={[type.caption, { color: color.active }]}>+{file.adds}</T>
        <T style={[type.caption, { color: color.destructive }]}>−{file.dels}</T>
      </Pressable>
      {open && (
        <ScrollView horizontal contentContainerStyle={code.scroll}>
          <View style={code.grow}>
            {file.hunks.map((hunk) => {
              const marks = diffMarks(hunk.rows)
              return (
                <View key={hunk.header}>
                  {file.hunks.length > 1 && <Text style={styles.hunk}>{hunk.header}</Text>}
                  {hunk.rows.map((row, i) => (
                    <Row
                      // biome-ignore lint/suspicious/noArrayIndexKey: a hunk's rows keep their order
                      key={i}
                      row={row}
                      parts={marks.get(row)}
                      anchor={diffAnchor(n, file.path, row.k === "d" ? -(row.o ?? 0) : row.n)}
                    />
                  ))}
                </View>
              )
            })}
            {file.hunks.length === 0 && <Text style={styles.hunk}>No line changes.</Text>}
          </View>
        </ScrollView>
      )}
    </View>
  )
}

function Row(props: { row: DiffRowView; parts: DiffRun[] | undefined; anchor: string }) {
  const { row, parts } = props
  const notes = useNotes()
  const back = row.k === "a" ? styles.add : row.k === "d" ? styles.del : null
  const no = row.k === "d" ? row.o : row.n
  return (
    <View style={[code.row, back, notes?.commented.has(props.anchor) && code.commented]}>
      {row.k === "m" ? (
        <Text style={code.gutter} />
      ) : (
        <LineNumber
          anchor={props.anchor}
          text={lineText(row.x)}
          label={`Comment on ${row.k === "d" ? "removed" : "new"} line ${no}`}
        >
          {no}
        </LineNumber>
      )}
      <Text style={[styles.sign, type.muted]}>{SIGN[row.k]}</Text>
      <Text selectable style={[code.code, row.k === "m" && [type.muted, code.comment]]}>
        {parts ? (
          parts.map((p, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a line's runs keep their places
            <Text key={i} style={p.kind === "same" ? null : styles[`${p.kind}Mark`]}>
              {p.text}
            </Text>
          ))
        ) : (
          <Toks toks={row.x} />
        )}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  file: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, padding: 10 },
  hunk: { fontFamily: mono, fontSize: 12, lineHeight: 20, padding: 4, color: color.agentInk },
  sign: { width: 14, fontFamily: mono, fontSize: 13, lineHeight: 20 },
  add: { backgroundColor: "#e9f5ee" },
  del: { backgroundColor: "#fdeceb" },
  addMark: { backgroundColor: "#bfe0cb" },
  delMark: { backgroundColor: "#f5c4c0" },
})
