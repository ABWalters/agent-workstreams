import { LANGUAGES } from "@threadwrangler/core"
import { View } from "react-native"
import { CheckRow } from "./pieces.tsx"

export function Languages(props: { picked: string[]; change: (codes: string[]) => void }) {
  const { picked, change } = props
  return (
    <View>
      <CheckRow
        label="Detect"
        note="Works for any language"
        on={picked.length === 0}
        onPress={() => change([])}
      />
      {LANGUAGES.map(([code, name]) => (
        <CheckRow
          key={code}
          label={name}
          on={picked.includes(code)}
          onPress={() =>
            change(picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code])
          }
        />
      ))}
    </View>
  )
}
