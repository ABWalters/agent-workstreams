import type { Reply, Upload } from "@threadwrangler/core"
import { Image, Pressable, StyleSheet, View } from "react-native"
import { HubImage } from "../ui/HubImage.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color, pt } from "../ui/theme.ts"

type Props = {
  reply: Pick<Reply, "removeImage" | "retryUpload" | "dropUpload">
  images: string[]
  uploads: Upload[]
  base: string
}

// Uploaded pictures, then those still on their way. A tap removes one, or tries a failed one again.
export function Thumbs({ reply, images, uploads, base }: Props) {
  if (images.length === 0 && uploads.length === 0) return null
  return (
    <View style={styles.row}>
      {images.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          accessibilityLabel="Remove picture"
          onPress={() => reply.removeImage(name)}
        >
          <HubImage uri={`${base}/${encodeURIComponent(name)}`} style={styles.thumb} />
          <View style={styles.remove}>
            <Icon name="xmark" size={10} />
          </View>
        </Pressable>
      ))}
      {uploads.map((item) => (
        <View key={item.key} style={[styles.thumb, styles.waiting]}>
          <Image source={{ uri: item.uri }} style={styles.preview} />
          {!item.failed && <T style={styles.words}>Uploading…</T>}
          {item.failed && (
            <>
              <Pressable onPress={() => reply.retryUpload(item.key)} hitSlop={8}>
                <T style={styles.words}>Retry</T>
              </Pressable>
              <Pressable onPress={() => reply.dropUpload(item.key)} hitSlop={8}>
                <T style={styles.words}>Remove</T>
              </Pressable>
            </>
          )}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingBottom: 8 },
  thumb: { width: 64, height: 64, borderRadius: 12, borderWidth: 1, borderColor: color.border },
  waiting: { alignItems: "center", justifyContent: "center", gap: 8 },
  words: { fontSize: pt(12) },
  preview: { ...StyleSheet.absoluteFill, borderRadius: 12, opacity: 0.35 },
  remove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.background,
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
})
