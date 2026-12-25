// Commenting on a page a client draws itself: what a tap does, which discussion is open, and the
// comment box, which speaks to the composer as a web page's does.
import {
  type BlockView,
  type Comment,
  type CommentBox,
  type PageCommand,
  partKey,
  partWord,
} from "@threadwrangler/contract"
import { blockNotes } from "./block-notes.ts"
import {
  commentKey,
  commentPlace,
  commentTap,
  composeWords,
  nextPending,
  type Place,
  typedIn,
} from "./comments.ts"
import type { DraftStore } from "./drafts.ts"
import { partsOf } from "./parts.ts"

export function createPageComments(options: {
  drafts: DraftStore
  blocks: () => BlockView[]
  finished: () => boolean
  // The box the composer should show, or none.
  box: (box: CommentBox | null) => void
  // The open discussion changed, or the page should go to a block.
  changed: (jump?: string) => void
}) {
  const { drafts, changed } = options
  let open: Place | null = null
  let sent: string | null = null
  let last: string | null = null
  const compose = () => drafts.getSnapshot().compose
  const find = (id: string) => options.blocks().find((b) => b.id === id)
  // A finished page and running work take no comment.
  const readOnly = (block: BlockView) => options.finished() || !!block.work

  const partAt = (id: string, anchor: string | undefined) => {
    const block = find(id)
    const key = partKey(anchor)
    return block && key
      ? [...partsOf(block.tree).values()].find((p) => partKey(p.anchor) === key)
      : undefined
  }
  const show = (place: Place | null) => {
    open = place
    changed()
  }
  const dismiss = () => {
    if (compose()) drafts.cancelCompose()
    show(null)
  }
  // Opens the box on a new comment, unless another one holds something.
  const start = (block: BlockView, quote?: string, anchor?: string, replyTo?: string) => {
    if (readOnly(block) || typedIn(compose())) return
    drafts.startCompose(block.id, quote, anchor, replyTo)
  }

  // Tells the composer about the box when it is another one; the typing is the composer's.
  const tell = () => {
    const c = compose()
    const key = c ? commentKey(c) : null
    if (key === sent) return
    sent = key
    if (!c || !key) return options.box(null)
    const part = partAt(c.block, c.anchor)
    // A whole piece's words are already marked: only chosen words are quoted in the box.
    const quote = c.replyTo || c.quote === part?.lead ? undefined : c.quote
    const kind = part ? partWord(part.kind) : c.anchor ? "line" : "block"
    options.box({
      key,
      ...composeWords({ ...c, quote }, kind),
      ...(quote ? { quote } : {}),
      text: c.text,
      images: c.images ?? [],
      arrow: 0.5,
    })
  }

  return {
    open: () => open,
    // Opens the discussion at a place, or none: for a view that picks the place itself.
    show,
    tell,
    // A new page forgets what the composer was told.
    reset() {
      sent = null
    },
    // A tap on a block, or on one piece of it.
    tap(block: BlockView, anchor?: string, lead?: string) {
      if (readOnly(block)) return
      const at = { block: block.id, ...(anchor ? { anchor } : {}) }
      const c = compose()
      const notes = blockNotes(
        block,
        drafts.getSnapshot().comments.filter((x) => x.block === block.id),
        partsOf(block.tree).values(),
      )
      const todo = commentTap({ open, compose: c }, at, notes.discussed(anchor))
      if (todo === "ignore") return
      dismiss()
      if (todo === "discussion") show(at)
      if (todo === "compose") drafts.startCompose(block.id, lead, anchor)
    },
    // The count at a place: opens its discussion, or shuts it.
    toggle(place: Place) {
      if (typedIn(compose())) return
      const same =
        open && open.block === place.block && partKey(open.anchor) === partKey(place.anchor)
      dismiss()
      if (!same) show(place)
    },
    close() {
      if (!typedIn(compose())) dismiss()
    },
    start,
    reply(block: BlockView, comment: Comment) {
      start(block, undefined, comment.anchor, comment.id)
    },
    edit(id: string) {
      if (!typedIn(compose())) drafts.startEdit(id)
    },
    remove(id: string) {
      drafts.removeComment(id)
    },
    // The composer's commands about the box and its comment count.
    hear(command: PageCommand): boolean {
      if (command.type === "comments") {
        const pending = drafts.getSnapshot().comments
        const next = nextPending(pending, last)
        if (!next) return true
        last = next.id
        const place = commentPlace(next, options.blocks())
        open = place
        changed(place.block)
        return true
      }
      if (!("key" in command)) return false
      const c = compose()
      if (!c || command.key !== commentKey(c)) return true
      if (command.type === "comment.close") {
        drafts.cancelCompose()
        return true
      }
      drafts.setComposeText(command.text)
      drafts.setComposeImages(command.images)
      if (command.type === "comment.add") drafts.addComment()
      return true
    },
  }
}

export type PageComments = Omit<
  ReturnType<typeof createPageComments>,
  "tell" | "reset" | "hear" | "open" | "show"
>
