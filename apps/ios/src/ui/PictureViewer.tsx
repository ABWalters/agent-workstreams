// One picture over the whole screen, pinch to zoom. Shown while `uri` is set.
import { Image, Modal, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import { IconButton } from "./kit.tsx"
import { color } from "./theme.ts"

export function PictureViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions()
  if (!uri) return null
  return (
    <Modal
      animationType="fade"
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <View style={styles.screen}>
          <ScrollView maximumZoomScale={5} centerContent>
            <Image
              accessibilityLabel="Attached image"
              source={{ uri }}
              resizeMode="contain"
              style={{ width, height }}
            />
          </ScrollView>
          <SafeAreaView style={styles.close}>
            <IconButton icon="xmark" label="Close" onPress={onClose} />
          </SafeAreaView>
        </View>
      </SafeAreaProvider>
    </Modal>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  close: { position: "absolute", top: 0, right: 0, padding: 12 },
})
