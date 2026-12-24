// A block as it was: drawn like any other, with nothing to answer, tick or comment on.
import type { BlockView } from "@threadwrangler/contract"
import { useMemo } from "react"
import { StyleSheet, View } from "react-native"
import { Block } from "./Block.tsx"

// `headless` drops the opening heading, where a line above already names the block.
export function OldBlock({ block, headless }: { block: BlockView; headless?: boolean }) {
  const shown = useMemo(() => {
    const [first, ...rest] = block.tree.children ?? []
    const cut = headless && !block.interactive && first?.type === "heading"
    return {
      ...block,
      // Another id, so nothing drafted on the block as it is now shows on this one.
      id: `${block.id}:before`,
      tree: cut ? { ...block.tree, children: rest } : block.tree,
      answered: true,
      comments: [],
      changed: null,
    }
  }, [block, headless])
  return (
    <View pointerEvents="none" style={styles.old}>
      <Block block={shown} old />
    </View>
  )
}

const styles = StyleSheet.create({ old: { opacity: 0.7 } })
