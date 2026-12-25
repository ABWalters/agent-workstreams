// What every drawn node needs from the page around it.
import type { PictureSizes } from "@threadwrangler/contract"
import type { Lookup, PageController, PageSnapshot } from "@threadwrangler/core"
import { createContext, useContext } from "react"
import type { ViewInstance } from "react-native"

export type PageContext = {
  page: PageController
  snapshot: PageSnapshot
  // Follows a link of the page, or of a file at `from`.
  link: (url: string, from?: string) => void
  // The attached files the drawn text may name, and how to read one.
  look: Lookup
  openFile: (id: string) => void
  // The hub's address.
  origin: string
  // Scrolls the open file to something in it. The page scrolls by block instead.
  bring?: (target: ViewInstance | null) => void
  // The address of a picture or page the hub stored for this thread.
  asset: (name: string) => string
  // The sizes the server sent for the stored pictures drawn here.
  sizes?: PictureSizes | undefined
  // Where a heading or footnote is drawn, for links to it.
  place: (id: string, view: ViewInstance | null) => void
  // What the comment box should stay above.
  reveal: (target: ViewInstance | null) => void
  // Whether a screen reader is on: each piece then gets a button to comment on it.
  screenReader: boolean
  // What is on screen under a change mark, to tell when it has been read. Returns the undo.
  watch: (ids: string[], target: ViewInstance, words: number) => () => void
}

export const Page = createContext<PageContext | null>(null)

export function usePage(): PageContext {
  const found = useContext(Page)
  if (!found) throw new Error("no page")
  return found
}
