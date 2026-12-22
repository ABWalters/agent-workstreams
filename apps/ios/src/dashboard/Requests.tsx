// What the user asked to have started, until the agent does.
import type { RequestView } from "@status-hub/contract"
import { requestModel, uploadUrl } from "@status-hub/core"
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
  useEffect(() => {
    if (!held) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [held])
  const over = held && model.seconds === 0
  useEffect(() => {
    if (!over) return
    const timer = setTimeout(hub.home.refresh, 600)
    return () => clearTimeout(timer)
  }, [over, hub])
  const after = async (work: Promise<boolean>) => {
    await work
    hub.home.refresh()
  }
  const failed = request.state === "undelivered"
  return (
    <View style={styles.card}>
      <T style={styles.head}>
        {model.fact} <T style={styles.context}>{model.context}</T>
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
      <View style={styles.row}>
        {held && (
          <Button
            quiet
            label="Undo"
            disabled={over}
            onPress={() => void after(hub.requests.undo(request))}
          />
        )}
        {(failed || (!held && model.stale)) && !model.gone && (
          <Button
            label={failed ? "Try again" : "Send again"}
            onPress={() => void after(hub.requests.retry(request))}
          />
        )}
        {(failed || (!held && model.stale)) && (
          <Button
            quiet
            label="Another session"
            onPress={() => router.push({ pathname: "/start", params: { retry: request.id } })}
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
