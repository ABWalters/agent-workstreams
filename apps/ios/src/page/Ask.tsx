// One Ask: a serif question, its options as rows and a last row for a typed answer. Choosing only
// drafts; the composer's one Send posts it.
import type { AskSpec, BlockView, Interactive } from "@threadwrangler/contract"
import { answerKey } from "@threadwrangler/contract"
import { answerView } from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Pressable, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { styles } from "./ask-styles.ts"
import { usePage } from "./context.ts"
import { OwnAnswer } from "./OwnAnswer.tsx"
import { PageText } from "./PageText.tsx"
import { type } from "./text.ts"

type Single = Extract<Interactive, { type: "ask" }>

function useAnswer(block: BlockView, question?: string) {
  const { snapshot } = usePage()
  const draft = snapshot.drafts.answers[answerKey(block.id, question)]
  const view = answerView(block, draft, question)
  // A finished page is read only, its unanswered questions too.
  return snapshot.view?.thread.state === "finished" ? { ...view, locked: true } : view
}

export function AskCard({ block, ask }: { block: BlockView; ask: Single }) {
  return (
    <View style={styles.card}>
      {!block.answered && <Header title="Question for you" />}
      {block.answered ? <Answered block={block} ask={ask} /> : <AskBody block={block} ask={ask} />}
    </View>
  )
}

export function Header({ title }: { title: string }) {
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
      {open && <AskBody block={block} ask={ask} {...(question ? { question } : {})} />}
    </View>
  )
}

export function AskBody({
  block,
  ask,
  question,
}: {
  block: BlockView
  ask: AskSpec
  question?: string
}) {
  const { page, snapshot } = usePage()
  const view = useAnswer(block, question)
  const [typing, setTyping] = useState(false)
  const key = answerKey(block.id, question)
  const pictured =
    !!snapshot.drafts.answers[key]?.images?.length || !!snapshot.uploads[key]?.uploads.length
  const other = typing || view.text !== "" || pictured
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
      <View style={styles.question}>
        <PageText style={type.lede}>{ask.question}</PageText>
      </View>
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
          view.locked ? (
            <T style={[type.strong, styles.grow]}>{view.text}</T>
          ) : (
            <OwnAnswer
              key={key}
              block={block}
              {...(question ? { question } : {})}
              text={view.text}
              autoFocus={typing && !view.text}
            />
          )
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
