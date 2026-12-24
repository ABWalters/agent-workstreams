// One block of the page: its tree, with the block's own Ask drawn over the page's drafts.
import { attrOf, type BlockView, pageNode, type TreeNode } from "@threadwrangler/contract"
import {
  blockNotes,
  commentedAnchors,
  comparedParts,
  foldId,
  partsOf,
  type Section,
  sectionState,
  sectionsOf,
  unreadSections,
} from "@threadwrangler/core"
import { memo, useEffect, useMemo } from "react"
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
import { SpokenComment, Target } from "./Part.tsx"
import { Steps } from "./Steps.tsx"
import { type } from "./text.ts"
import { WorkRow } from "./Work.tsx"

type Props = {
  block: BlockView
  error?: string
  // The tree with its changes marked, drawn in place of the block's own.
  shownTree?: TreeNode | undefined
  // A block as it was: only read.
  old?: boolean
  // A file that takes no comments.
  readOnly?: boolean | undefined
}

export const Block = memo(function Block(props: Props) {
  const { block, error, shownTree, old } = props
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
  const { page, snapshot } = usePage()
  const { comments, compose } = snapshot.drafts
  const shown = shownTree ?? block.tree
  const parts = useMemo(
    () => (shownTree ? comparedParts(shownTree, block.tree) : partsOf(block.tree)),
    [shownTree, block.tree],
  )
  const pending = comments.filter((c) => c.block === block.id)
  // A marked-up copy of the tree has no sections of its own to fold.
  const plain = old || !!shownTree
  const byHeading = useMemo(
    () => (plain ? null : sectionsOf(block.tree, block).byHeading),
    [block, plain],
  )
  const at = compose ?? snapshot.open
  const state = (section: Section) =>
    sectionState(section, {
      stored: snapshot.folds[foldId(block.id, section)],
      block,
      pending,
      parts,
      writing: at?.block === block.id ? at.anchor : undefined,
    })
  const set = (section: Section, closed: boolean) =>
    page.folds.set([{ id: foldId(block.id, section), hashes: section.hashes }], closed)
  // Going to this block opens what changed inside it.
  const { jump } = snapshot
  // biome-ignore lint/correctness/useExhaustiveDependencies: each jump once
  useEffect(() => {
    if (jump?.block !== block.id || !byHeading) return
    const mark = snapshot.changes.marks[block.id]
    const hides = unreadSections(mark)
    for (const section of byHeading.values()) {
      const now = state(section)
      if (now.closed && (now.updated > 0 || hides(section))) set(section, false)
    }
  }, [jump])
  const notes = {
    block,
    parts,
    layout: blockNotes(block, pending, parts.values()),
    commented: commentedAnchors(block, pending, compose),
    readOnly:
      !!old || !!props.readOnly || snapshot.view?.thread.state === "finished" || !!block.work,
    ...(byHeading ? { sections: { byHeading, state, set } } : {}),
  }
  const tree = <Nodes nodes={shown.children ?? []} draw={draw} />
  return (
    <Comments.Provider value={notes}>
      <View style={error ? styles.refused : undefined}>
        {error ? <T style={[type.small, styles.error]}>{error}</T> : null}
        {/* A block of one piece is the target itself. */}
        {parts.size === 0 ? (
          <>
            <Target>{tree}</Target>
            <SpokenComment word="block" />
          </>
        ) : (
          tree
        )}
        <Notes at={null} />
      </View>
    </Comments.Provider>
  )
})

const styles = StyleSheet.create({
  refused: { borderLeftWidth: 3, borderLeftColor: color.destructive, paddingLeft: 10 },
  error: { color: color.destructive, marginBottom: 6 },
})
