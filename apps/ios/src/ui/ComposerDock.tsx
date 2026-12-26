// The reply composer under a thread's page, or the comment box the page asks for, with the send's
// snackbar over it. The web view's page and the native one both sit on it.

import type { PageState } from "@threadwrangler/contract"
import { assetsUrl, type CommentCardState, createStore, type Reply } from "@threadwrangler/core"
import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { KeyboardStickyView } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { CommentCard } from "../composer/CommentCard.tsx"
import { NativeComposer } from "../composer/NativeComposer.tsx"
import { useHub, useStore } from "./hub.tsx"

const noCard = createStore<CommentCardState>({
  box: null,
  text: "",
  images: [],
  uploads: [],
  problem: null,
  undo: null,
  place: null,
})

export const useCommentBox = (reply: Reply | null) => useStore(reply?.card ?? noCard).box

export function ComposerDock(props: {
  reply: Reply | null
  // What the page says of itself; null until it has.
  shown: PageState | null
  snack: ReactNode
  onHeight: (height: number) => void
  // Whether a field of the composer or the comment box has the focus.
  onFocusChange?: (focused: boolean) => void
  onHome: () => void
  onPage: (id: string, server?: string) => void
}) {
  const { reply, shown, snack } = props
  const { origin } = useHub()
  const insets = useSafeAreaInsets()
  const box = useCommentBox(reply)
  // Until the page speaks there is no composer to sit on.
  if (!(reply && shown)) {
    return (
      <View pointerEvents="box-none" style={[styles.composer, { bottom: insets.bottom }]}>
        {snack}
      </View>
    )
  }
  const assets = assetsUrl(origin, reply.thread)
  return (
    <KeyboardStickyView
      style={[styles.composer, shown.hidden && !box && styles.hidden]}
      offset={{ opened: insets.bottom }}
    >
      <View style={{ paddingBottom: insets.bottom }}>
        {snack}
        <View
          onLayout={(e) => props.onHeight(e.nativeEvent.layout.height)}
          onFocus={() => props.onFocusChange?.(true)}
          onBlur={() => props.onFocusChange?.(false)}
        >
          {box ? (
            <CommentCard key={box.key} reply={reply} assets={assets} />
          ) : (
            <NativeComposer
              key={reply.thread}
              reply={reply}
              assets={assets}
              onHome={props.onHome}
              onPage={props.onPage}
            />
          )}
        </View>
      </View>
    </KeyboardStickyView>
  )
}

const styles = StyleSheet.create({
  composer: { position: "absolute", left: 0, right: 0, bottom: 0 },
  hidden: { display: "none" },
})
