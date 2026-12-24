// A block as it was: rendered, with nothing to answer or tick.
import type { BlockView } from "@threadwrangler/contract"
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
  thread: string
  block: BlockView
  assetUrl: (name: string) => string
}) {
  return (
    <div class="min-w-0" inert>
      <Blocks
        node={props.block.tree}
        ctx={{
          thread: props.thread,
          block: props.block,
          actions: READ_ONLY,
          assetUrl: props.assetUrl,
        }}
      />
    </div>
  )
}
