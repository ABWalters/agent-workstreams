// Quiet hours and pause, one for every server: where they differ, and which one is still to hear.
import { StyleSheet, View } from "react-native"
import { T } from "../kit.tsx"
import { Row, styles as rows, Section } from "./pieces.tsx"
import { QuietSection } from "./QuietSection.tsx"
import type { useSharedQuiet } from "./useSharedQuiet.ts"

export function Quiet(props: {
  shared: ReturnType<typeof useSharedQuiet>
  now: number
  name: string
  edit: (window: number) => void
}) {
  const { local, state, save, waiting, differing, adopt } = props.shared
  const data = state?.data
  if (!data || state.status === "old") return null
  const several = local.length > 1
  const names = waiting.map((e) => e.label.name).join(", ")
  return (
    <>
      {differing.length > 0 && (
        <Section title="Your servers differ">
          {differing.map(({ server, label }) => (
            <Row
              key={server.origin}
              label={`Use ${label.name}’s quiet hours`}
              onPress={() => adopt(server.origin)}
            />
          ))}
        </Section>
      )}
      <QuietSection
        settings={data.settings}
        now={props.now}
        name={props.name}
        off={!several && state.status === "offline"}
        save={save}
        edit={props.edit}
        where={several ? "on every server" : "on all your devices"}
      />
      {several && waiting.length > 0 && (
        <View style={styles.note}>
          <T style={rows.meta}>
            {names} {waiting.length === 1 ? "is told when it is" : "are told when they are"} back.
          </T>
        </View>
      )}
    </>
  )
}

const styles = StyleSheet.create({ note: { paddingTop: 8 } })
