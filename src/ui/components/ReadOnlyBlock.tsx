// A block as it was: rendered, with nothing to answer or tick.
import type { BlockView } from "@status-hub/contract"
import type { Actions } from "../actions.ts"
import { Blocks } from "../render/Tree.tsx"

export const READ_ONLY: Actions = {
  answer: () => ({ choice: [], text: "", locked: true, draft: false }),
  pick: () => {},
  other: () => {},
  setText: () => {},
  done: () => ({ on: false, locked: true, draft: false }),
  toggleDone: () => {},
}

export function ReadOnlyBlock(props: {
  workstream: string
  block: BlockView
  assetUrl: (name: string) => string
}) {
  return (
    <div class="min-w-0" inert>
      <Blocks
        node={props.block.tree}
        ctx={{
          workstream: props.workstream,
          block: props.block,
          actions: READ_ONLY,
          assetUrl: props.assetUrl,
        }}
      />
    </div>
  )
}
