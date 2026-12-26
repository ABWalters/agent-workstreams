// Every scroll view with text fields in it: the focused field is brought above the keyboard, and
// stays there while it grows. It listens on the UI thread, so it does not depend on a render that
// follows the focus.
import type { Ref } from "react"
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewProps,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller"

// Room under the caret: for the row of buttons a field may carry.
const BELOW = 56

export type KeyboardScroll = KeyboardAwareScrollViewRef

export function KeyboardScrollView(
  props: KeyboardAwareScrollViewProps & { ref?: Ref<KeyboardScroll> },
) {
  return <KeyboardAwareScrollView bottomOffset={BELOW} {...props} />
}
