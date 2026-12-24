// What every drawn node needs from the page around it.
import type { PageController, PageSnapshot } from "@status-hub/core"
import { createContext, useContext } from "react"

export type PageContext = {
  page: PageController
  snapshot: PageSnapshot
  // Follows a link of the page.
  link: (url: string) => void
  // Opens the hub's web page, which draws everything.
  web: () => void
}

export const Page = createContext<PageContext | null>(null)

export function usePage(): PageContext {
  const found = useContext(Page)
  if (!found) throw new Error("no page")
  return found
}
