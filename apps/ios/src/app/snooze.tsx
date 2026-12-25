// "Pick a time…": the native date and time wheel.
import DateTimePicker from "@react-native-community/datetimepicker"
import { router, useLocalSearchParams } from "expo-router"
import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { shelve } from "../dashboard/actions.ts"
import { useHub } from "../ui/hub.tsx"
import { Button } from "../ui/kit.tsx"
import { HubScope } from "../ui/servers.tsx"
import { color } from "../ui/theme.ts"

export default function Snooze() {
  const { id, server } = useLocalSearchParams<{ id: string; server: string }>()
  return (
    <HubScope server={server}>
      <Wheel id={id} />
    </HubScope>
  )
}

function Wheel({ id }: { id: string }) {
  const hub = useHub()
  const [at, setAt] = useState(() => new Date(Date.now() + 3_600_000))
  const save = async () => {
    router.back()
    await shelve(hub, id, "snooze", at.toISOString())
  }
  return (
    <View style={styles.screen}>
      <DateTimePicker
        value={at}
        mode="datetime"
        display="inline"
        minimumDate={new Date()}
        accentColor={color.primary}
        onValueChange={(_event, next) => setAt(next)}
      />
      <Button label="Snooze" onPress={() => void save()} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, paddingTop: 70, gap: 12, backgroundColor: color.background },
})
