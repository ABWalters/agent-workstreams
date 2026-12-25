// One comment, with Reply and Resolve, and a comment not yet sent, with Edit and Remove.
import { anchorLabel, type BlockView, type Comment } from "@threadwrangler/contract"
import { type CommentDraft, clock } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { HubImage } from "../ui/HubImage.tsx"
import { useHub } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

function Words(props: {
  who: "You" | "Agent"
  at?: string
  text: string
  images?: string[] | undefined
  quote?: string | undefined
  anchor?: string | undefined
}) {
  const { asset } = usePage()
  return (
    <View style={styles.message}>
      <T style={type.caption}>
        <T style={[type.caption, type.bold, props.who === "Agent" && styles.agent]}>{props.who}</T>
        <T style={[type.caption, type.muted]}> {props.at ? clock(props.at) : "Pending"}</T>
      </T>
      {props.quote || props.anchor ? (
        <T numberOfLines={2} style={[type.caption, type.muted, styles.quote]}>
          {props.quote ?? anchorLabel(props.anchor ?? "")}
        </T>
      ) : null}
      {props.text ? (
        <T selectable style={type.body}>
          {props.text}
        </T>
      ) : null}
      {props.images?.length ? (
        <View style={styles.pictures}>
          {props.images.map((name) => (
            <HubImage key={name} uri={asset(name)} style={styles.picture} />
          ))}
        </View>
      ) : null}
    </View>
  )
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <T style={[type.small, type.bold]}>{label}</T>
    </Pressable>
  )
}

export function PendingComment({ comment, stale }: { comment: CommentDraft; stale: boolean }) {
  const { page } = usePage()
  return (
    <View style={styles.pending}>
      <Words
        who="You"
        text={comment.text}
        images={comment.images}
        quote={comment.replyTo ? undefined : comment.quote}
        anchor={comment.replyTo ? undefined : comment.anchor}
      />
      {stale && (
        <T style={[type.caption, styles.stale]}>
          The block changed after you wrote this. Check it still applies.
        </T>
      )}
      <View style={styles.actions}>
        <Action label="Edit" onPress={() => page.comments.edit(comment.id)} />
        <Action label="Remove" onPress={() => page.comments.remove(comment.id)} />
      </View>
    </View>
  )
}

export function CommentEntry(props: {
  block: BlockView
  comment: Comment
  replies: CommentDraft[]
  readOnly: boolean
}) {
  const { comment } = props
  const { page } = usePage()
  const { notices } = useHub()
  const resolved = comment.status === "resolved"
  const [unfolded, setUnfolded] = useState(false)
  const resolve = (on: boolean) =>
    page.resolve(comment.id, on).then(
      () => {
        if (on) {
          notices.notify({
            text: "Resolved",
            action: { label: "Undo", run: () => void resolve(false) },
            undo: true,
          })
        }
      },
      () => notices.notify({ text: "Could not reach the server. Try again." }),
    )
  if (resolved && !unfolded) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        onPress={() => setUnfolded(true)}
        style={styles.folded}
      >
        <T style={[type.small, type.bold]}>Resolved</T>
        <T numberOfLines={1} style={[type.small, type.muted, styles.grow]}>
          {comment.text}
        </T>
      </Pressable>
    )
  }
  return (
    <View style={styles.comment}>
      <Words
        who="You"
        at={comment.at}
        text={comment.text}
        images={comment.images}
        quote={comment.quote}
        anchor={comment.anchor}
      />
      {(comment.replies ?? []).map((m) => (
        <Words
          key={m.id}
          who={m.by === "agent" ? "Agent" : "You"}
          at={m.at}
          text={m.text}
          images={m.images}
        />
      ))}
      {props.replies.map((c) => (
        <PendingComment key={c.id} comment={c} stale={false} />
      ))}
      <View style={styles.actions}>
        <T style={[type.caption, type.muted, styles.grow]}>
          {comment.status === "outdated"
            ? "Outdated: the block changed"
            : resolved
              ? "Resolved"
              : ""}
        </T>
        {!props.readOnly && (
          <>
            <Action label={resolved ? "Reopen" : "Resolve"} onPress={() => resolve(!resolved)} />
            <Action label="Reply" onPress={() => page.comments.reply(props.block, comment)} />
          </>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  comment: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.border },
  pending: { borderStyle: "dashed", borderTopWidth: 1, borderTopColor: color.borderStrong },
  message: { paddingHorizontal: 12, paddingVertical: 8, gap: 3 },
  agent: { color: color.agentInk },
  quote: { borderLeftWidth: 2, borderLeftColor: color.borderStrong, paddingLeft: 8 },
  pictures: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  picture: { width: 72, height: 72, borderRadius: 8, backgroundColor: color.muted },
  actions: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  action: { minHeight: 40, justifyContent: "center", paddingHorizontal: 10 },
  folded: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, padding: 12 },
  stale: { color: color.destructive, paddingHorizontal: 12 },
  grow: { flex: 1, paddingLeft: 8 },
})
