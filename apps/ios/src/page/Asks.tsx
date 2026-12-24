// An Asks group: one card that shows one numbered question at a time, with a step for each.
import type { BlockView, Interactive } from "@threadwrangler/contract"
import { answerKey } from "@threadwrangler/contract"
import {
  answerView,
  nextOpen,
  openingSelection,
  reselect,
  type StepState,
  stepLabel,
  stepState,
} from "@threadwrangler/core"
import { useEffect, useRef, useState } from "react"
import { Pressable, View } from "react-native"
import { Button, Icon, T } from "../ui/kit.tsx"
import { AskBody, Header } from "./Ask.tsx"
import { styles } from "./ask-styles.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

type Stack = Extract<Interactive, { type: "asks" }>

export function AsksCard({ block, stack }: { block: BlockView; stack: Stack }) {
  const { snapshot } = usePage()
  const ids = stack.asks.map((a) => a.id)
  const stateOf = (id: string): StepState => {
    const view = answerView(block, snapshot.drafts.answers[answerKey(block.id, id)], id)
    return stepState(view.locked, view.draft)
  }
  const states = ids.map(stateOf)
  const [selected, setSelected] = useState(() => openingSelection(ids, stateOf))
  // A removed or reordered question takes the selection with it; a sent one hands it on.
  const before = useRef({ ids, states })
  useEffect(() => {
    const was = before.current
    before.current = { ids, states }
    const sent = was.states[was.ids.indexOf(selected)] !== "sent" && stateOf(selected) === "sent"
    const to = sent ? nextOpen(ids, stateOf, selected) : reselect(was.ids, ids, selected)
    if (to && to !== selected) setSelected(to)
  })
  const { jump } = snapshot
  useEffect(() => {
    if (jump?.block === block.id && jump.question) setSelected(jump.question)
  }, [jump, block.id])

  const at = Math.max(0, ids.indexOf(selected))
  const ask = stack.asks[at]
  const ready = states.filter((s) => s !== "open").length
  if (!ask) return null
  return (
    <View style={styles.card}>
      <Header title={`${stack.title || "Questions for you"} · ${ready} of ${ids.length} ready`} />
      <View style={styles.steps}>
        {stack.asks.map((a, i) => {
          const state = states[i] ?? "open"
          return (
            <Pressable
              key={a.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === at }}
              accessibilityLabel={stepLabel({
                number: i + 1,
                total: ids.length,
                question: a.question,
                state,
                changed: false,
              })}
              onPress={() => setSelected(a.id)}
              style={[
                styles.step,
                state === "drafted" && styles.drafted,
                state === "sent" && styles.sentStep,
                i === at && styles.current,
              ]}
            >
              {state === "sent" ? (
                <Icon name="checkmark" size={13} />
              ) : (
                <T style={[type.small, type.bold]}>{i + 1}</T>
              )}
            </Pressable>
          )
        })}
      </View>
      <T style={[type.caption, type.muted, styles.number]}>
        Question {at + 1} of {ids.length}
      </T>
      <AskBody key={ask.id} block={block} ask={ask} question={ask.id} />
      <View style={styles.moves}>
        <Button
          quiet
          label="Back"
          disabled={at === 0}
          onPress={() => setSelected(ids[at - 1] ?? selected)}
        />
        <Button
          quiet
          label="Next"
          disabled={at === ids.length - 1}
          onPress={() => setSelected(ids[at + 1] ?? selected)}
        />
      </View>
    </View>
  )
}
