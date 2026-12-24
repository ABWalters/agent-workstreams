// What every drawn node needs from the page around it.
import type { PageController, PageSnapshot } from "@status-hub/core"
import { createContext, useContext } from "react"
import type { ViewInstance } from "react-native"

export type PageContext = {
  page: PageController
  snapshot: PageSnapshot
  // Follows a link of the page.
  link: (url: string) => void
  // The address of a picture or page the hub stored for this workstream.
  asset: (name: string) => string
  // Opens the hub's web page, which draws everything.
  web: () => void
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
