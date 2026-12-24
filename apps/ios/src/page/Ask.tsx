// One Ask: a serif question, its options as rows and a last row for a typed answer. Choosing only
// drafts; the composer's one Send posts it. An Asks group is one card that shows one question.
import type { AskSpec, BlockView, Interactive } from "@status-hub/contract"
import { answerKey } from "@status-hub/contract"
import {
  answerView,
  nextOpen,
  openingSelection,
  reselect,
  type StepState,
  stepLabel,
  stepState,
} from "@status-hub/core"
import { useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { Button, Icon, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

type Single = Extract<Interactive, { type: "ask" }>
type Stack = Extract<Interactive, { type: "asks" }>

function useAnswer(block: BlockView, question?: string) {
  const { snapshot } = usePage()
  const draft = snapshot.drafts.answers[answerKey(block.id, question)]
  return answerView(block, draft, question)
}

export function AskCard({ block, ask }: { block: BlockView; ask: Single }) {
  return (
    <View style={styles.card}>
      {!block.answered && <Header title="Question for you" />}
      {block.answered ? <Answered block={block} ask={ask} /> : <Body block={block} ask={ask} />}
    </View>
  )
}

function Header({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <Icon name="questionmark.circle" size={14} tint={color.mutedForeground} />
      <T style={styles.headerText}>{title}</T>
    </View>
  )
}

// A settled question in one row; a tap opens it, read only.
function Answered({ block, ask, question }: { block: BlockView; ask: AskSpec; question?: string }) {
  const [open, setOpen] = useState(false)
  const view = useAnswer(block, question)
  const labels = ask.options.filter((o) => view.choice.includes(o.id)).map((o) => o.label)
  const answer = view.skipped ? "Skipped" : labels.join(", ") || view.text
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.answered}
      >
        <Icon name="checkmark" size={14} />
        <T numberOfLines={1} style={[type.small, type.muted, styles.grow]}>
          {ask.question}
        </T>
        <T numberOfLines={1} style={[type.small, type.bold, styles.shrink]}>
          {answer}
        </T>
      </Pressable>
      {open && <Body block={block} ask={ask} {...(question ? { question } : {})} />}
    </View>
  )
}

function Body({ block, ask, question }: { block: BlockView; ask: AskSpec; question?: string }) {
  const { page } = usePage()
  const view = useAnswer(block, question)
  const [typing, setTyping] = useState(false)
  const other = typing || view.text !== ""
  // A field that leaves with the card never blurs.
  useEffect(() => () => page.setTyping(false), [page])
  const radio = (on: boolean) => (
    <View style={[styles.radio, ask.multi && styles.square, on && styles.on]}>
      {on && <View style={[styles.dot, ask.multi && styles.square]} />}
    </View>
  )
  const role = ask.multi ? "checkbox" : "radio"
  return (
    <View>
      <T selectable style={[type.lede, styles.question]}>
        {ask.question}
      </T>
      {ask.options.map((option) => {
        const on = view.choice.includes(option.id)
        return (
          <Pressable
            key={option.id}
            accessibilityRole={role}
            accessibilityState={{ checked: on, disabled: view.locked }}
            disabled={view.locked}
            onPress={() => {
              setTyping(false)
              page.pick(block, option.id, ask.multi, question)
            }}
            style={styles.option}
          >
            {radio(on)}
            <T style={[type.strong, styles.grow, view.locked && !on && type.muted]}>
              {option.label}
            </T>
            {option.recommended && <T style={styles.recommended}>Recommended</T>}
          </Pressable>
        )
      })}
      <Pressable
        // With the field open, a screen reader reaches the field itself.
        accessible={!other}
        accessibilityRole={role}
        accessibilityState={{ checked: other, disabled: view.locked }}
        disabled={view.locked || other}
        onPress={() => {
          setTyping(true)
          page.other(block, question)
        }}
        style={[styles.option, styles.last]}
      >
        {radio(other)}
        {other ? (
          <TextInput
            accessibilityLabel="Your own answer"
            placeholder="Type your own answer…"
            placeholderTextColor={color.mutedForeground}
            autoFocus={typing && !view.text}
            editable={!view.locked}
            multiline
            value={view.text}
            onChangeText={(text) => page.setText(block, text, question)}
            onFocus={() => page.setTyping(true)}
            onBlur={() => page.setTyping(false)}
            style={styles.field}
          />
        ) : (
          <T style={[type.strong, type.muted, styles.grow]}>Type your own answer…</T>
        )}
      </Pressable>
      <View style={styles.foot}>
        {view.draft && !view.locked && (
          <View style={styles.draft}>
            <T style={[type.caption, type.muted]}>
              {view.skipped ? "Skipped" : "Draft"} · sends with your Send
            </T>
          </View>
        )}
        {view.locked && view.skipped && <T style={[type.small, type.muted]}>Skipped</T>}
        {!view.locked && (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              setTyping(false)
              page.skip(block, question)
            }}
            style={styles.skip}
          >
            <T style={[type.small, type.muted, styles.underline]}>
              {view.skipped ? "Undo skip" : "Skip"}
            </T>
          </Pressable>
        )}
      </View>
    </View>
  )
}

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
      <Body key={ask.id} block={block} ask={ask} question={ask.id} />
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

const styles = StyleSheet.create({
  card: {
    marginVertical: 4,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.border,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 7 },
  headerText: { fontSize: 14, fontFamily: font.medium, color: color.mutedForeground, flex: 1 },
  question: { marginTop: 10, marginBottom: 12 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  last: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.border },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  square: { borderRadius: 5 },
  on: { borderColor: color.primary, backgroundColor: color.primary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.onPrimary },
  recommended: { fontSize: 12, fontFamily: font.medium, color: color.agentInk },
  field: { flex: 1, padding: 0, fontSize: 16, fontFamily: font.medium, color: color.foreground },
  foot: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 12 },
  draft: {
    height: 24,
    justifyContent: "center",
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.borderStrong,
    backgroundColor: color.muted,
  },
  skip: { minHeight: 32, justifyContent: "center" },
  underline: { textDecorationLine: "underline" },
  answered: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  grow: { flex: 1 },
  shrink: { flexShrink: 1, maxWidth: "45%" },
  steps: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  step: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  drafted: { backgroundColor: color.muted, borderStyle: "dashed" },
  sentStep: { backgroundColor: color.muted },
  current: { borderColor: color.primary, borderWidth: 2 },
  number: { marginTop: 14 },
  moves: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
})
