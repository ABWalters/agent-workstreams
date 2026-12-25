// Offline and signed-out servers, loading and empty.
import { clock, type HomeSnapshot } from "@threadwrangler/core"
import { router } from "expo-router"
import type { SFSymbol } from "expo-symbols"
import type { ReactNode } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { ServerBadge } from "../ui/ServerBadge.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { useSignIn } from "../ui/signin/useSignIn.ts"
import { color, font } from "../ui/theme.ts"

// What the list cannot show as it should, one line each, above it.
export function Banners() {
  const servers = useServers()
  const state = useServersHome()
  const { down } = state
  const [first] = down
  // The app cannot see whether the tailnet is on: a guess from which servers are gone.
  const own = down.every((d) => !servers.entry(d.origin)?.server.hosted)
  const read = Math.max(0, ...down.map((d) => d.readAt ?? 0))
  const title =
    down.length === 1 && first ? (
      <Said server={first.origin} rest="is offline" />
    ) : (
      `${down.length} servers are offline`
    )
  return (
    <>
      {first && (
        <Banner
          icon="wifi.slash"
          title={title}
          note={[
            own ? "Is your tailnet on?" : "Check the network.",
            read ? `Showing ${clock(new Date(read).toISOString())}.` : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {!read && <Link label="Settings" onPress={() => router.push("/settings")} />}
          <Link label="Retry" onPress={servers.home.refresh} />
        </Banner>
      )}
      {state.signedOut.map((s) => (
        <SignedOut key={s.origin} origin={s.origin} />
      ))}
      {state.outdatedServers.map((s) => (
        <Banner
          key={s.origin}
          icon="arrow.up.circle"
          title={<Said server={s.origin} rest="needs an update" />}
          note="This app needs a newer server. Update the server, then try again."
        >
          <Link label="Retry" onPress={servers.home.refresh} />
        </Banner>
      ))}
    </>
  )
}

// A sentence about a server, which starts with its name.
function Said({ server, rest }: { server: string; rest: string }) {
  return (
    <View style={styles.said}>
      <ServerBadge server={server} size="say" full />
      <T style={styles.bold}> {rest}</T>
    </View>
  )
}

function SignedOut({ origin }: { origin: string }) {
  const servers = useServers()
  const { busy, error, start } = useSignIn(origin, () => servers.signedIn(origin))
  return (
    <Banner
      icon="key"
      title={<Said server={origin} rest="signed out" />}
      note={error ?? "Its threads are hidden."}
    >
      <Link label="Sign in" onPress={() => !busy && void start()} />
    </Banner>
  )
}

function Banner(props: { icon: SFSymbol; title: ReactNode; note: string; children: ReactNode }) {
  return (
    <View style={styles.offline} accessibilityRole="alert">
      <Icon name={props.icon} size={18} />
      <View style={styles.grow}>
        {typeof props.title === "string" ? <T style={styles.bold}>{props.title}</T> : props.title}
        <T style={styles.small}>{props.note}</T>
      </View>
      {props.children}
    </View>
  )
}

export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <T style={styles.bold}>{label}</T>
    </Pressable>
  )
}

export function Loading() {
  return (
    <View style={styles.list} accessibilityLabel="Loading">
      {["52%", "40%", "60%", "46%"].map((width) => (
        <View key={width} style={styles.skeleton}>
          <View style={[styles.bar, { width: width as `${number}%` }]} />
          <View style={[styles.bar, { width: "90%" }]} />
        </View>
      ))}
    </View>
  )
}

const EMPTY = {
  needs: "You get a notification when an agent asks something.",
  moving: "Nothing is with an agent.",
  snoozed: "Nothing is snoozed.",
  archived: "Nothing is archived.",
}

export function Empty({ state }: { state: HomeSnapshot }) {
  const { home } = useServers()
  const view = state.awayView ?? state.tab
  const moving = state.counts.moving
  return (
    <View style={styles.empty}>
      <T style={styles.muted}>
        {!state.awayView && state.nothingHere ? state.nothingHere : EMPTY[view]}
      </T>
      {view === "needs" && moving > 0 && (
        <Link label={`See ${moving} with agent ›`} onPress={() => home.navigate("#moving")} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  offline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: color.muted,
  },
  grow: { flex: 1 },
  said: { flexDirection: "row" },
  bold: { fontFamily: font.bold },
  small: { fontSize: 13, color: color.mutedForeground },
  muted: { color: color.mutedForeground, lineHeight: 22 },
  link: { minHeight: 44, justifyContent: "center" },
  list: { gap: 10 },
  skeleton: {
    gap: 10,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.border,
  },
  bar: { height: 12, borderRadius: 6, backgroundColor: color.muted },
  empty: { paddingVertical: 24 },
})
