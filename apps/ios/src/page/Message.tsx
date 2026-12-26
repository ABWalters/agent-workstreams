// An email or chat message the agent wants to send. Approve, edit, reject or skip are drafts for the
// page's one Send. Where the agent cannot send, the card opens your own app and asks whether you sent
// it. The hub never sends anything.
import { type BlockView, type MessageContent, mailto, recipient } from "@threadwrangler/contract"
import { clock, type MessageDraft, messageView, stagedWords, wordDiff } from "@threadwrangler/core"
import * as Linking from "expo-linking"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native"
import { copyText } from "../ui/copy.ts"
import { useHub } from "../ui/hub.tsx"
import { Button, Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { card } from "./card.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

const CLIP = 16

export function Message({ block }: { block: BlockView }) {
  const { page, snapshot, link } = usePage()
  const draft = snapshot.drafts.messages[block.id] ?? {}
  const finished = snapshot.view?.thread.state === "finished"
  const view = messageView(finished ? { ...block, answered: true } : block, draft)
  const [editing, setEditing] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState("")
  const [all, setAll] = useState(false)
  const [shown, open] = [view.shown, view.open]
  const clipped = view.long && !all
  // A field that leaves with the card never blurs.
  useEffect(() => () => page.setTyping(false), [page])

  const set = (patch: MessageDraft) => page.setMessage(block, { ...draft, ...patch })
  const decide = (decision: MessageDraft["decision"], extra: MessageDraft = {}) => {
    page.setTyping(false)
    setEditing(false)
    setRejecting(false)
    set({ decision, ...extra })
  }
  const { notices } = useHub()
  const copy = () => void copyText(shown.body, notices)
  const openApp = () => {
    set({ opened: true })
    if (view.email) {
      const address = mailto(shown)
      if (!address.full) copy()
      Linking.openURL(address.href).catch(() => {})
      return
    }
    copy()
    if (view.spec?.link) link(view.spec.link)
  }
  if (view.done) return <Row block={block} />

  const field = { onFocus: () => page.setTyping(true), onBlur: () => page.setTyping(false) }
  const secondary = (
    <>
      <Button quiet label="Skip" onPress={() => decide("skip")} />
      <Button quiet label="Reject" onPress={() => setRejecting(true)} />
      <Button quiet label="Edit" onPress={() => setEditing(true)} />
    </>
  )
  return (
    <View style={card.box}>
      <View style={card.head}>
        <Icon name={view.email ? "envelope" : "bubble"} size={14} tint={color.mutedForeground} />
        <T style={[card.headText, card.grow]}>
          {editing ? `Editing the ${view.email ? "email" : view.noun}` : view.title}
        </T>
        {view.edited && !editing && view.state.status !== "changed" && (
          <T style={[type.caption, type.muted]}>Edited by you</T>
        )}
      </View>
      {view.state.status === "changed" && open && (
        <Warning
          title="The agent changed this after you approved it"
          text="Your earlier approval no longer counts. Changes are marked."
        />
      )}
      {view.state.status === "failed" && view.spec?.failed ? (
        <Warning title="The agent could not send it" text={view.spec.failed} />
      ) : null}
      {editing ? (
        <Editor
          content={shown}
          email={view.email}
          field={field}
          onChange={(edit) => set({ edit })}
        />
      ) : (
        <Words content={shown} old={view.old} chat={view.app} lines={clipped ? CLIP : undefined} />
      )}
      {view.long && !editing && (
        <Link label={all ? "Show less" : "Show all the text"} onPress={() => setAll(!all)} />
      )}

      {view.state.status === "approved" ? (
        <T style={[type.small, type.muted]}>
          You approved it at {clock(view.state.at ?? "")}. With the agent; not marked as sent yet.
        </T>
      ) : !open ? null : draft.decision ? (
        <View style={card.foot}>
          <View style={card.grow}>
            <T style={type.strong}>{stagedWords(draft.decision, view.edited)}</T>
            <T style={[type.small, type.muted]}>
              {draft.note ? `“${draft.note}”` : "Press Send to tell the agent."}
            </T>
          </View>
          <Button
            quiet
            label="Undo"
            onPress={() => set({ decision: undefined, note: undefined })}
          />
        </View>
      ) : editing ? (
        <>
          {view.problem && <T style={[type.small, styles.problem]}>{view.problem}</T>}
          <View style={card.actions}>
            <Button
              quiet
              label="Discard edits"
              onPress={() => {
                page.setTyping(false)
                setEditing(false)
                set({ edit: undefined })
              }}
            />
            <Button
              label={view.theirs ? "Done" : "Approve with edits"}
              disabled={!!view.problem}
              onPress={() => {
                if (!view.theirs) return decide("approve")
                page.setTyping(false)
                setEditing(false)
              }}
            />
          </View>
        </>
      ) : rejecting ? (
        <>
          <TextInput
            accessibilityLabel="What should change?"
            placeholder="What should change? (optional)"
            placeholderTextColor={color.mutedForeground}
            multiline
            value={note}
            onChangeText={setNote}
            style={styles.field}
            {...field}
          />
          <View style={card.actions}>
            <Button
              quiet
              label="Cancel"
              onPress={() => {
                page.setTyping(false)
                setRejecting(false)
              }}
            />
            <Button
              label={note.trim() ? "Reject with note" : "Reject"}
              onPress={() => decide("reject", { note })}
            />
          </View>
        </>
      ) : view.theirs && draft.opened ? (
        <>
          <T style={[type.small, type.muted]}>Did you send it? The agent waits for this.</T>
          <View style={card.actions}>
            <Button quiet label="Back" onPress={() => set({ opened: false })} />
            <Button quiet label="Copy" onPress={copy} />
            <Button quiet label="Open again" onPress={openApp} />
            <Button label="Mark as sent" onPress={() => decide("sent", { edit: shown })} />
          </View>
        </>
      ) : view.theirs ? (
        <>
          <T style={[type.small, type.muted]}>
            The agent cannot send this. You send it from {view.app ?? "your mail app"}.
          </T>
          <View style={card.actions}>
            {secondary}
            <Button
              label={openWords(view.email, view.spec?.link, view.app)}
              disabled={!!view.problem}
              onPress={openApp}
            />
          </View>
          <Link label="Copy the text" onPress={copy} />
        </>
      ) : (
        <>
          <T style={[type.small, type.muted]}>
            If you approve, the agent sends exactly this{" "}
            {view.email ? "email, to this address" : "message, to this recipient"}.
          </T>
          <View style={card.actions}>
            {secondary}
            {clipped ? (
              <Button label="Read it all" onPress={() => setAll(true)} />
            ) : (
              <Button
                label={
                  view.state.status === "changed"
                    ? "Approve new version"
                    : view.edited
                      ? "Approve with edits"
                      : "Approve"
                }
                disabled={!!view.problem}
                onPress={() => decide("approve")}
              />
            )}
          </View>
        </>
      )}
    </View>
  )
}

const openWords = (email: boolean, url: string | undefined, app: string | undefined) => {
  if (email) return "Open in Mail"
  return url ? `Copy and open ${app}` : `Copy for ${app}`
}

function Warning({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.warning}>
      <T style={type.strong}>{title}</T>
      <T style={[type.small, type.muted]}>{text}</T>
    </View>
  )
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={card.link}>
      <T style={[type.small, type.link]}>{label}</T>
    </Pressable>
  )
}

function Changes({ before, after }: { before: string; after: string }) {
  return wordDiff(before, after).map((part, i) => (
    <Text
      // biome-ignore lint/suspicious/noArrayIndexKey: the runs keep their order
      key={i}
      style={part.kind === "add" ? styles.added : part.kind === "del" ? type.struck : null}
    >
      {part.text}
    </Text>
  ))
}

// `old` is the text the shown one is compared with.
function Words(props: {
  content: MessageContent
  old: MessageContent | undefined
  chat: string | undefined
  lines: number | undefined
}) {
  const { content, old, chat } = props
  const who = recipient(content.to)
  const moved = old && old.to !== content.to ? old : undefined
  return (
    <View style={styles.words}>
      <T selectable style={type.body}>
        <T style={[type.body, type.muted]}>To </T>
        {moved ? (
          <Changes before={moved.to} after={content.to} />
        ) : (
          <>
            <T style={[type.body, type.bold]}>{who.name || who.address}</T>
            {(chat || who.name) && (
              <T style={[type.small, type.muted]}> {chat ? `on ${chat}` : who.address}</T>
            )}
          </>
        )}
      </T>
      {!chat && (
        <T selectable style={type.lede}>
          <Changes before={old?.subject ?? content.subject ?? ""} after={content.subject ?? ""} />
        </T>
      )}
      <T selectable numberOfLines={props.lines} style={[type.body, chat && styles.bubble]}>
        <Changes before={old?.body ?? content.body} after={content.body} />
      </T>
    </View>
  )
}

function Editor(props: {
  content: MessageContent
  email: boolean
  field: { onFocus: () => void; onBlur: () => void }
  onChange: (content: MessageContent) => void
}) {
  // The address alone is edited; a name in to= stays with it.
  const who = recipient(props.content.to)
  const set = (patch: Partial<MessageContent>) => props.onChange({ ...props.content, ...patch })
  return (
    <View style={styles.words}>
      {props.email && (
        <>
          <TextInput
            accessibilityLabel="To"
            autoCapitalize="none"
            keyboardType="email-address"
            value={who.address}
            onChangeText={(a) => set({ to: who.name ? `${who.name} <${a}>` : a })}
            style={styles.field}
            {...props.field}
          />
          <TextInput
            accessibilityLabel="Subject"
            value={props.content.subject ?? ""}
            onChangeText={(subject) => set({ subject })}
            style={styles.field}
            {...props.field}
          />
        </>
      )}
      <TextInput
        accessibilityLabel="Message text"
        multiline
        value={props.content.body}
        onChangeText={(body) => set({ body })}
        style={[styles.field, styles.text]}
        {...props.field}
      />
    </View>
  )
}

// Sent, rejected and skipped messages take one row; a tap opens the exact text.
function Row({ block }: { block: BlockView }) {
  const [open, setOpen] = useState(false)
  const view = messageView(block)
  const { status, content, by, at } = view.state
  const who = recipient(content.to)
  const what =
    status === "sent"
      ? by === "user"
        ? "You sent it"
        : "Sent"
      : status === "rejected"
        ? "Rejected"
        : "Skipped"
  return (
    <View style={card.box}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <T style={type.strong}>
          {what} · {who.name || who.address}
        </T>
        <T numberOfLines={1} style={[type.small, type.muted]}>
          {at ? `${clock(at)} · ` : ""}
          {content.subject ?? content.body}
        </T>
      </Pressable>
      {open && <Words content={content} old={undefined} chat={view.app} lines={undefined} />}
    </View>
  )
}

const styles = StyleSheet.create({
  warning: { padding: 10, borderRadius: 10, backgroundColor: color.agentSoft },
  words: { gap: 8 },
  bubble: { padding: 12, borderRadius: 14, backgroundColor: color.muted, overflow: "hidden" },
  added: { backgroundColor: "#d5ecdd" },
  field: {
    minHeight: 40,
    padding: 10,
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: 10,
    fontSize: pt(16),
    fontFamily: font.sans,
    color: color.foreground,
  },
  text: { minHeight: 140, textAlignVertical: "top" },
  problem: { color: color.destructive },
})
