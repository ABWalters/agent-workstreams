// What is on its way to the agent: the Sent card while it waits, one line once it has replied.
import type { BlockView, SentPhase, SentSend } from "@threadwrangler/contract"
import { onlyUnread, pendingSends } from "@threadwrangler/contract"
import { agentWords, clock, keptLine, sentDay, sentLines } from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { HubImage } from "../ui/HubImage.tsx"
import { Button, Dot, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

export function SentCard(props: {
  sends: SentSend[]
  blocks: BlockView[]
  phase: Exclude<SentPhase, "receipt">
}) {
  const { page, asset } = usePage()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const pending = pendingSends(props.sends)
  const held = pending.filter((s) => s.state === "held").at(-1)
  const unsent = pending.find((s) => s.unsent)
  const failed = props.phase === "failed"
  const since = pending[0]?.sentAt ?? pending[0]?.at ?? new Date(now).toISOString()
  const day = sentDay(since, now)
  const wait = held ? "With the agent" : capital(agentWords(since, now))
  const noListener = pending.every((s) => s.state !== "undelivered" || s.noListener)
  const [title, rest] = unsent
    ? ["Not sent yet.", "No connection."]
    : failed
      ? onlyUnread(props.sends)
        ? ["Not read yet.", "No agent has read it."]
        : ["Not delivered.", noListener ? "No agent is listening." : "No session to wake."]
      : [day ? `${day}.` : "Sent.", `${wait}.`]
  const lines = pending.flatMap((s) => sentLines(s.items, props.blocks))
  const count = pending.reduce((n, s) => n + s.items.length, 0)
  return (
    <View style={styles.card}>
      <T style={type.heading}>
        {title} <T style={[type.heading, type.muted]}>{rest}</T>
      </T>
      {(unsent || failed || !day) && (
        <View style={styles.lines}>
          {lines.map((line, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a send's lines keep their order
            <View key={i} style={styles.line}>
              <T style={[type.caption, type.muted, styles.label]}>{line.label}</T>
              <View style={styles.grow}>
                <T style={type.small}>{line.text}</T>
                {line.images && (
                  <View style={styles.pictures}>
                    {line.images.map((name) => (
                      <HubImage
                        key={name}
                        accessibilityLabel="Attached picture"
                        uri={asset(name)}
                        style={styles.picture}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
      {unsent ? (
        <>
          <T style={[type.small, type.muted]}>It goes by itself when you are back online.</T>
          <View style={styles.buttons}>
            <Button label="Try now" onPress={() => void page.retry()} />
            <Button quiet label="Edit" onPress={() => void page.undo(unsent.id)} />
          </View>
        </>
      ) : failed ? (
        <>
          <T style={[type.small, type.muted]}>{keptLine(count)}</T>
          <View style={styles.buttons}>
            <Button label="Try again" onPress={() => void page.retry()} />
          </View>
        </>
      ) : (
        <View style={styles.meta}>
          <Dot />
          <T style={[type.small, type.muted, styles.grow]}>
            {held ? `Sent at ${clock(since)}` : `Delivered to the session at ${clock(since)}`}
          </T>
          {held && (
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => void page.undo(held.id)}
            >
              <T style={[type.small, type.bold]}>Undo</T>
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}

export function Receipt({ send }: { send: SentSend }) {
  const n = send.items.length
  return (
    <T style={[type.small, type.muted]}>
      You sent {n === 1 ? "1 item" : `${n} items`} at {clock(send.sentAt ?? send.at)} · the agent
      replied at {clock(send.ackedAt ?? send.at)}
    </T>
  )
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const styles = StyleSheet.create({
  card: { padding: 18, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: color.border },
  lines: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  line: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  label: { width: 62 },
  grow: { flex: 1 },
  pictures: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  picture: { width: 56, height: 56, borderRadius: 8, backgroundColor: color.muted },
  meta: { flexDirection: "row", alignItems: "center", gap: 8 },
  buttons: { flexDirection: "row", gap: 8 },
})
