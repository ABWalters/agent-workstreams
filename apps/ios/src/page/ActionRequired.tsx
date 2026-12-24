// A step only you can take: what to do, and one button that drafts it as done for the next Send.
import type { BlockView } from "@status-hub/contract"
import type { ReactNode } from "react"
import { View } from "react-native"
import { Button, Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { card } from "./card.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

export function ActionRequired(props: { block: BlockView; label: string; children: ReactNode }) {
  const { page, snapshot } = usePage()
  const { block } = props
  const draft = !block.answered && snapshot.drafts.done.includes(block.id)
  const on = block.answered || draft
  const locked = block.answered || snapshot.view?.workstream.state === "finished"
  return (
    <View style={card.box}>
      <View style={card.head}>
        <Icon
          name={on ? "checkmark" : "hand.point.up.left"}
          size={14}
          tint={on ? color.done : color.agent}
        />
        <T style={card.headText}>{on ? "Action done" : "Action for you"}</T>
      </View>
      <T style={[type.strong, on && type.struck]}>{props.label}</T>
      <View>{props.children}</View>
      <View style={card.foot}>
        {draft && <T style={[type.caption, type.muted, card.grow]}>Done · sends with your Send</T>}
        {locked ? (
          block.answered && <T style={[type.small, type.muted]}>Done</T>
        ) : (
          <Button
            label={draft ? "Undo" : "Mark done"}
            quiet={draft}
            onPress={() => page.toggleDone(block)}
          />
        )}
      </View>
    </View>
  )
}
