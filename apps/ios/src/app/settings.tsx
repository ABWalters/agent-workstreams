import { router } from "expo-router"
import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Snack } from "../dashboard/Snack.tsx"
import { SettingsScreen } from "../ui/settings/SettingsScreen.tsx"
import { styles } from "../ui/styles.ts"

export default function Settings() {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <SettingsScreen onClose={() => router.back()} />
      <Snack />
    </View>
  )
}
