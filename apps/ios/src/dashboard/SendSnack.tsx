// The snackbar of a send: "Sent", a ring that runs down while the hub holds it, and Undo. A swipe
// puts it away; the send goes on.
import type { Pill } from "@threadwrangler/core"
import { router } from "expo-router"
import { useContext, useEffect, useMemo, useState } from "react"
import { AccessibilityInfo, PanResponder, Pressable, StyleSheet, View } from "react-native"
import { HubContext, useEach } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
import { useServers } from "../ui/servers.tsx"
import { color, font } from "../ui/theme.ts"
import { Ring } from "./Ring.tsx"
import { useWide } from "./useWide.ts"

const SWIPE = 40

export type Sent = { server: string; pill: Pill; here: string | null }

// The newest send of any server. `here` is the thread on screen, null on Home; it belongs to the
// server this is scoped to.
export function useSendPill(here: string | null): Sent | null {
  const { entries } = useServers()
  const current = useContext(HubContext)?.origin
  const trays = useEach(useMemo(() => entries.map((e) => e.hub.tray), [entries]))
  const [, tick] = useState(0)
  useEffect(() => {
    if (trays.every((t) => t.length === 0)) return
    const timer = setInterval(() => tick((n) => n + 1), 200)
    return () => clearInterval(timer)
  }, [trays])
  const found = entries.flatMap(({ hub }) => {
    const own = hub.origin === current ? here : null
    const pill = hub.tray.pill(own)
    return pill ? [{ server: hub.origin, pill, here: own }] : []
  })
  return found.sort((a, b) => b.pill.entry.at - a.pill.entry.at)[0] ?? null
}

// Read out once for each send, and again when its words change.
function Said({ text }: { text: string }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text])
  return null
}

export function SendSnack({ server, pill, here }: Sent) {
  const servers = useServers()
  const hub = servers.entry(server)?.hub
  const wide = useWide()
  const { entry, action, text } = pill
  // The whole time, not what is left: the words must hold still as the ring runs.
  const said = action === "Undo" ? `${text}. Undo for ${Math.ceil(pill.ms / 1000)} seconds.` : text
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > SWIPE) hub?.tray.hide(pill.id)
        },
      }),
    [hub, pill.id],
  )
  const open = (id: string) => {
    if (!wide) return router.push({ pathname: "/thread/[id]", params: { id, server } })
    servers.selection.set({ server, id })
    router.dismissTo("/")
  }
  const press = async () => {
    if (!hub) return
    const thread = entry.thread
    if (action === "Open") return thread && open(thread)
    if (entry.kind === "start") {
      await hub.start.undo(entry.id)
      return router.push({ pathname: "/start", params: { server } })
    }
    if (!thread) return
    await hub.reply(thread).undo(entry.id)
    // Too late: it stays sent, and the snackbar says so.
    const late = hub.tray.getSnapshot().some((e) => e.id === entry.id && e.state === "late")
    if (!late && here !== thread) open(thread)
  }
  return (
    <View style={[styles.snack, !action && styles.plain]} {...swipe.panHandlers}>
      <Said key={pill.id} text={said} />
      <Ring key={`${pill.id} ${entry.until}`} left={pill.left} ms={pill.ms} bad={pill.bad} />
      <T style={styles.text} numberOfLines={1}>
        {text}
      </T>
      {action && (
        <Pressable accessibilityRole="button" onPress={() => void press()} style={styles.button}>
          <T style={[styles.text, styles.action]}>{action}</T>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  snack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    alignSelf: "center",
    maxWidth: "95%",
    minHeight: 52,
    marginBottom: 8,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: 999,
    backgroundColor: color.primary,
  },
  plain: { paddingRight: 20 },
  text: { color: color.onPrimary, flexShrink: 1 },
  button: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  action: { fontFamily: font.bold },
})
