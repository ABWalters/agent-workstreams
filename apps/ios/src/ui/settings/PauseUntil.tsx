// "Pick a time…" for a pause: the native date and time wheel.
import DateTimePicker from "@react-native-community/datetimepicker"
import { useState } from "react"
import { View } from "react-native"
import { Button } from "../kit.tsx"
import { color } from "../theme.ts"

export function PauseUntil({ pick }: { pick: (at: Date) => void }) {
  const [at, setAt] = useState(() => new Date(Date.now() + 3_600_000))
  return (
    <View style={{ gap: 12 }}>
      <DateTimePicker
        value={at}
        mode="datetime"
        display="inline"
        minimumDate={new Date()}
        accentColor={color.primary}
        onValueChange={(_event, next) => setAt(next)}
      />
      <Button label="Pause" onPress={() => pick(at)} />
    </View>
  )
}
