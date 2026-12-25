// What a block's drawn nodes need to take comments: its pieces, and its comments and pending ones.
import type { BlockView, TreeNode } from "@threadwrangler/contract"
import type { BlockPart, blockNotes, Section, SectionState } from "@threadwrangler/core"
import { createContext, useContext } from "react"
import type { PressableProps } from "react-native"

export type BlockNotes = {
  block: BlockView
  parts: Map<TreeNode, BlockPart>
  layout: ReturnType<typeof blockNotes>
  // Code and diff lines that already have a comment.
  commented: Set<string>
  // A finished page and running work are only read.
  readOnly: boolean
  // The collapsible sections, when this block is drawn with them.
  sections?: Folding
}

export type Folding = {
  byHeading: Map<TreeNode, Section>
  state: (section: Section) => SectionState
  set: (section: Section, closed: boolean) => void
}

export const Comments = createContext<BlockNotes | null>(null)

export const useNotes = () => useContext(Comments)

// The anchor of the piece some words are in, when the block has pieces.
export const PieceAnchor = createContext<string | undefined>(undefined)

// The press of the piece some content is in, for what has to take the touch itself (Sideways.tsx).
export const PiecePress = createContext<PressableProps | null>(null)
