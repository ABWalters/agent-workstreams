// One block of the page: its tree, with the block's own Ask drawn over the page's drafts.
import { attrOf, type BlockView, pageNode, type TreeNode } from "@status-hub/contract"
import { blockNotes, commentedAnchors, partsOf } from "@status-hub/core"
import { memo, useMemo } from "react"
import { StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { ActionRequired } from "./ActionRequired.tsx"
import { AskCard } from "./Ask.tsx"
import { AsksCard } from "./Asks.tsx"
import { usePage } from "./context.ts"
import { Message } from "./Message.tsx"
import { type Draw, Nodes } from "./Node.tsx"
import { Notes } from "./Notes.tsx"
import { Comments } from "./notes-context.ts"
import { Target } from "./Part.tsx"
import { Steps } from "./Steps.tsx"
import { type } from "./text.ts"
import { WorkRow } from "./Work.tsx"

export const Block = memo(function Block({ block, error }: { block: BlockView; error?: string }) {
  const draw: Draw = (node: TreeNode) => {
    const { interactive } = block
    const n = pageNode(node)
    if (n?.type !== "mdxJsxFlowElement" && n?.type !== "mdxJsxTextElement") return null
    if (n.name === "Ask" && interactive?.type === "ask") {
      return <AskCard block={block} ask={interactive} />
    }
    if (n.name === "Asks" && interactive?.type === "asks") {
      return <AsksCard block={block} stack={interactive} />
    }
    if (n.name === "Message" && interactive?.type === "message") return <Message block={block} />
    if (n.name === "Steps") return <Steps block={block} />
    const inner = <Nodes nodes={node.children ?? []} draw={draw} />
    if (n.name === "ActionRequired") {
      return (
        <ActionRequired block={block} label={attrOf(node, "label") ?? "Mark done"}>
          {inner}
        </ActionRequired>
      )
    }
    if (n.name === "WorkInProgress") {
      return (
        <WorkRow block={block} title={attrOf(node, "title") ?? ""}>
          {inner}
        </WorkRow>
      )
    }
    return null
  }
  const { snapshot } = usePage()
  const { comments, compose } = snapshot.drafts
  const parts = useMemo(() => partsOf(block.tree), [block.tree])
  const pending = comments.filter((c) => c.block === block.id)
  const notes = {
    block,
    parts,
    layout: blockNotes(block, pending, parts.values()),
    commented: commentedAnchors(block, pending, compose),
    readOnly: snapshot.view?.workstream.state === "finished" || !!block.work,
  }
  const tree = <Nodes nodes={block.tree.children ?? []} draw={draw} />
  return (
    <Comments.Provider value={notes}>
      <View style={error ? styles.refused : undefined}>
        {error ? <T style={[type.small, styles.error]}>{error}</T> : null}
        {/* A block of one piece is the target itself. */}
        {parts.size === 0 ? <Target>{tree}</Target> : tree}
        <Notes at={null} />
      </View>
    </Comments.Provider>
  )
})

const styles = StyleSheet.create({
  refused: { borderLeftWidth: 3, borderLeftColor: color.destructive, paddingLeft: 10 },
  error: { color: color.destructive, marginBottom: 6 },
})
