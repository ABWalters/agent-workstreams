import { Pressable, Text, View } from "react-native"
import { styles } from "./styles.ts"

type Props = {
  title?: string
  message: string
  onRetry: () => void
  onChange: () => Promise<void>
}

export function Problem({ title = "Can't open the hub", message, onRetry, onChange }: Props) {
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{message}</Text>
      <Pressable accessibilityRole="button" style={styles.button} onPress={onRetry}>
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.link} onPress={() => void onChange()}>
        <Text style={styles.text}>Change hub address</Text>
      </Pressable>
    </View>
  )
}
