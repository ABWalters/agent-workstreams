// What a block's drawn nodes need to take comments: its pieces, and its threads and pending ones.
import type { BlockView, TreeNode } from "@status-hub/contract"
import type { BlockPart, blockNotes } from "@status-hub/core"
import { createContext, useContext } from "react"

export type BlockNotes = {
  block: BlockView
  parts: Map<TreeNode, BlockPart>
  layout: ReturnType<typeof blockNotes>
  // Code and diff lines that already have a comment.
  commented: Set<string>
  // A finished page and running work are only read.
  readOnly: boolean
}

export const Comments = createContext<BlockNotes | null>(null)

export const useNotes = () => useContext(Comments)
