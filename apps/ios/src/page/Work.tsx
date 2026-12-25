// Work in progress: what the agent is doing now, one row per block with the time so far. It never
// asks for anything.
import { type BlockView, elapsedWords, expectWords, type Stopped } from "@threadwrangler/contract"
import { clock } from "@threadwrangler/core"
import { router } from "expo-router"
import { type ReactNode, useEffect, useState } from "react"
import { ActivityIndicator, StyleSheet, View } from "react-native"
import { useHub } from "../ui/hub.tsx"
import { Button, T } from "../ui/kit.tsx"
import { NudgeButton } from "../ui/NudgeButton.tsx"
import { color } from "../ui/theme.ts"
import { card } from "./card.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

export function WorkRow(props: { block: BlockView; title: string; children: ReactNode }) {
  const { snapshot } = usePage()
  const stopped = snapshot.view?.stopped
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(tick)
  }, [])
  const work = props.block.work
  return (
    <View style={styles.row}>
      {stopped ? null : <ActivityIndicator size="small" color={color.agent} />}
      <View style={card.grow}>
        <T style={type.strong}>{props.title}</T>
        <View>{props.children}</View>
      </View>
      {work && (
        <View style={styles.time}>
          <T style={type.small}>
            {stopped ? clock(work.started) : elapsedWords(work.started, now)}
          </T>
          <T style={[type.caption, type.muted]}>
            {stopped ? "started" : work.expect ? expectWords(work.expect) : ""}
          </T>
        </View>
      )}
    </View>
  )
}

// Over the first of neighbouring rows.
export function WorkHead(props: { count: number; stopped: Stopped | null; titles: string[] }) {
  const { count, stopped } = props
  const { page, snapshot } = usePage()
  const { start, hosted, origin: server } = useHub()
  const view = snapshot.view
  if (!stopped) {
    return (
      <View style={styles.head}>
        <T style={[card.headText, card.grow]}>In progress{count > 1 ? ` · ${count}` : ""}</T>
        <T style={[type.caption, type.muted]}>Nothing for you to do</T>
      </View>
    )
  }
  return (
    <View style={card.box}>
      <T style={type.strong}>May have stopped</T>
      <T style={[type.small, type.muted]}>
        {stopped.why === "ended"
          ? "The session has ended."
          : `No word from the agent since ${clock(stopped.at)}.`}
      </T>
      {view && stopped.why === "quiet" ? (
        <NudgeButton
          thread={view.thread.id}
          stale={{ since: stopped.at, minutes: 0 }}
          nudge={view.nudges.at(-1) ?? null}
          onDone={() => void page.refresh()}
        />
      ) : view && !hosted ? (
        <Button
          quiet
          label="Hand to a session"
          onPress={() => {
            start.handOver(view.thread, props.titles)
            router.push({ pathname: "/start", params: { server } })
          }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", paddingBottom: 6 },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  time: { alignItems: "flex-end" },
})
