// A picture from the library or the camera, scaled down to a JPEG the hub takes.
import { ImageManipulator, SaveFormat } from "expo-image-manipulator"
import * as ImagePicker from "expo-image-picker"
import { ActionSheetIOS, Alert } from "react-native"

export type Picture = { uri: string; base64: string; mime: string }

// The longest side and the quality the web page uses.
const SIDE = 1600
const QUALITY = 0.85

async function pick(camera: boolean): Promise<Picture | null> {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    Alert.alert("The camera is not allowed", "Allow it in Settings to take a photo.")
    return null
  }
  const result = camera
    ? await ImagePicker.launchCameraAsync()
    : await ImagePicker.launchImageLibraryAsync()
  const source = result.assets?.[0]
  if (!source) return null
  const limit = { maxWidth: SIDE, maxHeight: SIDE }
  const image = await ImageManipulator.manipulate(source.uri, limit).renderAsync()
  const saved = await image.saveAsync({
    base64: true,
    compress: QUALITY,
    format: SaveFormat.JPEG,
  })
  return saved.base64 ? { uri: saved.uri, base64: saved.base64, mime: "image/jpeg" } : null
}

export function choosePicture(done: (picture: Picture) => void) {
  ActionSheetIOS.showActionSheetWithOptions(
    { options: ["Photo library", "Take a photo", "Cancel"], cancelButtonIndex: 2 },
    async (index) => {
      if (index > 1) return
      const picture = await pick(index === 1).catch((error: Error) => {
        Alert.alert("That picture could not be read", error.message)
        return null
      })
      if (picture) done(picture)
    },
  )
}
