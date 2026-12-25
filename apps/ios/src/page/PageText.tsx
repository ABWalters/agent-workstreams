// A run of the page's words. Selecting some of them offers Comment and Quote in reply.
import { type ReactNode, useContext } from "react"
import type { StyleProp, TextStyle } from "react-native"
import { SelectableText } from "../ui/SelectableText.tsx"
import { usePage } from "./context.ts"
import { PieceAnchor, useNotes } from "./notes-context.ts"

export function PageText(props: { style?: StyleProp<TextStyle>; children: ReactNode }) {
  const notes = useNotes()
  const anchor = useContext(PieceAnchor)
  const { page, reveal } = usePage()
  const menu =
    notes && !notes.readOnly
      ? [
          {
            title: "Comment",
            run(words: string) {
              // Nothing was tapped, so nothing is scrolled into view for the box.
              reveal(null)
              page.comments.start(notes.block, words.trim().slice(0, 500), anchor)
            },
          },
          { title: "Quote in reply", run: (words: string) => page.quote(words.trim()) },
        ]
      : undefined
  return (
    <SelectableText style={props.style} menu={menu}>
      {props.children}
    </SelectableText>
  )
}
