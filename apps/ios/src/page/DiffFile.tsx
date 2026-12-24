// A diff kept as a file, too big for a fence: the page reads it from the hub and it is parsed
// here, as the web page does.
import { type DiffFileView, diffModel } from "@threadwrangler/pages/code-model"
import { useEffect, useMemo } from "react"
import { T } from "../ui/kit.tsx"
import { usePage } from "./context.ts"
import { DiffBlock } from "./Diff.tsx"
import { type } from "./text.ts"

type Props = { name: string | undefined; n: number; title: string | undefined; fold: string[] }

export function DiffFile({ name, n, title, fold }: Props) {
  const { page, snapshot } = usePage()
  useEffect(() => {
    if (name) page.loadText(name)
  }, [page, name])
  const text = name ? snapshot.texts[name] : null
  const files = useMemo(() => text && parse(text), [text])
  if (text === null || files === null) {
    return <T style={[type.small, type.muted]}>This diff could not be loaded.</T>
  }
  if (!files) return <T style={[type.small, type.muted]}>Loading diff…</T>
  return <DiffBlock node={{ type: "diffBlock", n, fold, files, ...(title ? { title } : {}) }} />
}

function parse(text: string): DiffFileView[] | null {
  try {
    return diffModel(text)
  } catch {
    return null
  }
}
