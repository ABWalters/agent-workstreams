// The running text of a paragraph, heading or cell: nested text, so it wraps as one.
import { type FileEntry, pageNode, type TreeNode } from "@threadwrangler/contract"
import { deadLink, fileOf, textRuns } from "@threadwrangler/core"
import type { ReactNode } from "react"
import { StyleSheet } from "react-native"
import { useTextSpan } from "../ui/SelectableText.tsx"
import { selection } from "../ui/selection.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

const HTML = new Set(["br", "kbd", "sub", "sup"])

// Whether a node sits inside a line of text. Anything else is drawn as a block of its own.
export function isInline(node: TreeNode): boolean {
  const n = pageNode(node)
  if (!n) return false
  if (n.type === "mdxJsxTextElement" || n.type === "mdxJsxFlowElement") return HTML.has(n.name)
  return INLINE.has(n.type)
}

const INLINE = new Set<string>([
  "text",
  "inlineCode",
  "break",
  "strong",
  "emphasis",
  "delete",
  "link",
  "footnoteReference",
  "ins",
  "del",
])

export function Inline({ nodes }: { nodes: TreeNode[] }): ReactNode {
  // biome-ignore lint/suspicious/noArrayIndexKey: the tree never changes under a node
  return nodes.map((node, i) => <Span key={i} node={node} />)
}

function Span({ node }: { node: TreeNode }): ReactNode {
  const { link, look } = usePage()
  const Text = useTextSpan()
  const n = pageNode(node)
  const inner = <Inline nodes={node.children ?? []} />
  if (!n) return inner
  const file = fileOf(node, look)
  if (file) return <FileLink file={file} />
  // A relative link inside a file that leads to nothing attached is plain words.
  if (deadLink(node, look)) return inner
  switch (n.type) {
    case "text": {
      if (look.files.length === 0) return <Text>{n.value}</Text>
      return textRuns(n.value, look).map((run, i) =>
        "file" in run ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the words never change under a node
          <FileLink key={i} file={run.file} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: as above
          <Text key={i}>{run.text}</Text>
        ),
      )
    }
    case "break":
      return <Text>{"\n"}</Text>
    case "inlineCode":
      return <Text style={type.code}>{n.value}</Text>
    case "strong":
      return <Text style={type.bold}>{inner}</Text>
    case "emphasis":
      return <Text style={type.italic}>{inner}</Text>
    case "delete":
      return <Text style={type.struck}>{inner}</Text>
    case "del":
      return <Text style={[type.struck, type.muted]}>{inner}</Text>
    case "ins":
      return <Text style={styles.added}>{inner}</Text>
    case "link":
      return (
        <Text
          accessibilityRole="link"
          style={type.link}
          onPress={() => {
            selection.linkAt = Date.now()
            link(n.url)
          }}
        >
          {inner}
        </Text>
      )
    case "footnoteReference":
      return (
        <Text
          accessibilityRole="link"
          accessibilityLabel={`Footnote ${n.n}`}
          style={[type.caption, type.link]}
          onPress={() => {
            selection.linkAt = Date.now()
            link(`#${n.target}`)
          }}
        >
          {" "}
          [{n.n}]
        </Text>
      )
    case "mdxJsxTextElement":
    case "mdxJsxFlowElement":
      if (n.name === "br") return <Text>{"\n"}</Text>
      return n.name === "kbd" ? <Text style={type.code}>{inner}</Text> : inner
    default:
      return inner
  }
}

// An attached file named inside a sentence. A dot marks an unread one.
function FileLink({ file }: { file: FileEntry }) {
  const { openFile } = usePage()
  const Text = useTextSpan()
  return (
    <Text
      accessibilityRole="link"
      accessibilityLabel={`${file.title}${file.unread ? `, ${file.unread}` : ""}`}
      style={[type.link, type.bold]}
      onPress={() => {
        selection.linkAt = Date.now()
        openFile(file.id)
      }}
    >
      {file.unread ? `${file.title} ●` : file.title}
    </Text>
  )
}

const styles = StyleSheet.create({ added: { backgroundColor: "rgba(74,83,196,0.16)" } })
