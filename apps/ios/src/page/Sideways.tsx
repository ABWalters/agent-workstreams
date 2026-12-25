// What scrolls sideways inside a piece that takes a tap: a table, code, a diff.
//
// The piece's Pressable is around it, and React Native on iOS lets nothing inside the view that
// holds the touch scroll. So the content here holds it instead, and passes the press on: the scroll
// view, being outside, can then take the finger over. Never put a bare horizontal ScrollView inside
// a Target unless what is in it takes the touch itself.
import { type ReactNode, useContext } from "react"
import { Pressable, ScrollView, type StyleProp, type ViewStyle } from "react-native"
import { PiecePress } from "./notes-context.ts"

export function Sideways(props: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  contentStyle?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
}) {
  const press = useContext(PiecePress)
  return (
    <ScrollView horizontal style={props.style} contentContainerStyle={props.contentContainerStyle}>
      <Pressable accessible={false} {...press} style={props.contentStyle}>
        {props.children}
      </Pressable>
    </ScrollView>
  )
}
