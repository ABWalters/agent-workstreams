// Text whose words can be selected, with our own items first in the selection menu. It needs a build
// of ours: Expo Go has no native part for it, so there it is React Native's text, which only copies
// the whole run.
//
// Strings written directly inside are wrapped by the library. A component inside must draw its own
// words with `useTextSpan()`: what it returns as a bare string or a React Native <Text> is not text
// to the native view.
import Constants, { ExecutionEnvironment } from "expo-constants"
import {
  type ComponentType,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react"
import { Platform, type StyleProp, Text, type TextProps, type TextStyle } from "react-native"
import { textStyle } from "./kit.tsx"
import { selection } from "./selection.ts"

export type MenuItem = { title: string; run: (words: string) => void }

type NativeProps = TextProps & {
  uiTextView: boolean
  menuItems?: string[]
  onMenuItem?: (event: { nativeEvent: { index: number; text: string } }) => void
  onSelectionChange?: (event: { nativeEvent: { start: number; end: number } }) => void
}

const native =
  Platform.OS === "ios" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
// Read only where it can draw, so Expo Go never asks for the native part.
const UITextView: ComponentType<NativeProps> | null = native
  ? require("@bsky.app/react-native-uitextview").UITextView
  : null

const Span = createContext<ComponentType<TextProps>>(Text)
export const useTextSpan = () => useContext(Span)

function NativeSpan(props: TextProps) {
  return UITextView ? <UITextView uiTextView {...props} /> : <Text {...props} />
}

export function SelectableText(props: {
  style?: StyleProp<TextStyle>
  menu?: MenuItem[] | undefined
  children: ReactNode
}) {
  const { style, menu, children } = props
  // Whether this run holds the selection, to let go of it when the run leaves the page.
  const mine = useRef(false)
  useEffect(
    () => () => {
      if (mine.current) selection.active = false
    },
    [],
  )
  if (!UITextView) {
    return (
      <Text selectable style={[textStyle, style]}>
        {children}
      </Text>
    )
  }
  return (
    <Span.Provider value={NativeSpan}>
      <UITextView
        uiTextView
        selectable
        style={[textStyle, style]}
        menuItems={menu?.map((m) => m.title) ?? []}
        onMenuItem={(e) => menu?.[e.nativeEvent.index]?.run(e.nativeEvent.text)}
        onSelectionChange={(e) => {
          mine.current = e.nativeEvent.end > e.nativeEvent.start
          selection.active = mine.current
        }}
      >
        {children}
      </UITextView>
    </Span.Provider>
  )
}
