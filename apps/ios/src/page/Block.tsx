// One block of the page: its tree, with the block's own Ask drawn over the page's drafts.
import { type BlockView, pageNode, type TreeNode } from "@status-hub/contract"
import { memo } from "react"
import { StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { AskCard } from "./Ask.tsx"
import { AsksCard } from "./Asks.tsx"
import { type Draw, Nodes } from "./Node.tsx"
import { type } from "./text.ts"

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
    return null
  }
  return (
    <View style={error ? styles.refused : undefined}>
      {error ? <T style={[type.small, styles.error]}>{error}</T> : null}
      <Nodes nodes={block.tree.children ?? []} draw={draw} />
    </View>
  )
})

const styles = StyleSheet.create({
  refused: { borderLeftWidth: 3, borderLeftColor: color.destructive, paddingLeft: 10 },
  error: { color: color.destructive, marginBottom: 6 },
})
