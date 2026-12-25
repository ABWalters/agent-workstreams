// What the user asked to have started, until the agent does.
import type { RequestView } from "@threadwrangler/contract"
import { requestModel, retryLabel, retryOutcome, uploadUrl } from "@threadwrangler/core"
import { router } from "expo-router"
import { useEffect, useState } from "react"
import { Image, Pressable, StyleSheet, View } from "react-native"
import { useHub } from "../ui/hub.tsx"
import { Button, T } from "../ui/kit.tsx"
import { PictureViewer } from "../ui/PictureViewer.tsx"
import { color, font } from "../ui/theme.ts"

export function RequestCard({ request }: { request: RequestView }) {
  const hub = useHub()
  const [now, setNow] = useState(Date.now)
  const [picture, setPicture] = useState<string | null>(null)
  const model = requestModel(request, now)
  const held = request.state === "held"
  const unsent = !!request.unsent
  // A wait turns into "Still waiting" by itself.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const [retry, setRetry] = useState<{ busy: boolean; at: number | null }>({
    busy: false,
    at: null,
  })
  // Busy until Home was read again, so the card shows where the try ended.
  const after = async (work: () => Promise<unknown>) => {
    setRetry({ busy: true, at: null })
    try {
      await work()
      await hub.home.refresh()
    } finally {
      setRetry({ busy: false, at: Date.now() })
    }
  }
  const failed = request.state === "undelivered"
  return (
    <View style={styles.card}>
      <T style={styles.head}>
        {unsent ? "Not sent yet." : model.fact}{" "}
        <T style={styles.context}>{unsent ? "No connection." : model.context}</T>
      </T>
      <T style={styles.to}>To {request.toTitle}</T>
      {!!request.text && <T numberOfLines={2}>{request.text}</T>}
      {!!request.images?.length && (
        <View style={styles.row}>
          {request.images.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="imagebutton"
              accessibilityLabel="Open attached image"
              onPress={() => setPicture(uploadUrl(hub.origin, name))}
            >
              <Image source={{ uri: uploadUrl(hub.origin, name) }} style={styles.thumb} />
            </Pressable>
          ))}
        </View>
      )}
      {(unsent || failed) && !!retryOutcome(retry, unsent ? "sent" : "delivered") && (
        <T accessibilityLiveRegion="polite">{retryOutcome(retry, unsent ? "sent" : "delivered")}</T>
      )}
      <View style={styles.row}>
        {unsent && (
          <>
            <Button
              label={retryLabel(retry.busy, "Try now")}
              disabled={retry.busy}
              onPress={() => void after(() => hub.start.flush())}
            />
            <Button
              quiet
              label="Edit"
              onPress={() =>
                void hub.start
                  .undo(request.id)
                  .then(() => router.push({ pathname: "/start", params: { server: hub.origin } }))
              }
            />
          </>
        )}
        {(failed || (!held && model.stale)) && !model.gone && (
          <Button
            label={retryLabel(retry.busy, failed ? "Try again" : "Send again")}
            disabled={retry.busy}
            onPress={() => void after(() => hub.requests.retry(request))}
          />
        )}
        {(failed || (!held && model.stale)) && (
          <Button
            quiet
            label="Another session"
            onPress={() =>
              router.push({ pathname: "/start", params: { retry: request.id, server: hub.origin } })
            }
          />
        )}
      </View>
      <PictureViewer uri={picture} onClose={() => setPicture(null)} />
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: 6, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: color.border },
  head: { fontFamily: font.serifMedium, fontSize: 18 },
  context: { fontFamily: font.serifMedium, fontSize: 18, color: color.mutedForeground },
  to: { color: color.mutedForeground, fontSize: 13 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumb: { width: 56, height: 56, borderRadius: 10 },
})
