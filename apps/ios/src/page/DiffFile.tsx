// A diff kept as a file, too big for a fence: read from the hub and parsed here, as the web page
// does.
import { type DiffFileView, diffModel } from "@threadwrangler/pages/code-model"
import { useEffect, useState } from "react"
import { T } from "../ui/kit.tsx"
import { DiffBlock } from "./Diff.tsx"
import { type } from "./text.ts"

type Props = { uri: string | undefined; n: number; title: string | undefined; fold: string[] }

export function DiffFile({ uri, n, title, fold }: Props) {
  const [files, setFiles] = useState<DiffFileView[] | "failed" | null>(null)
  useEffect(() => {
    if (!uri) return
    let live = true
    fetch(uri)
      .then(async (r) => (r.ok ? diffModel(await r.text()) : "failed"))
      .catch(() => "failed" as const)
      .then((found) => live && setFiles(found))
    return () => {
      live = false
    }
  }, [uri])
  if (!uri || files === "failed") {
    return <T style={[type.small, type.muted]}>This diff could not be loaded.</T>
  }
  if (!files) return <T style={[type.small, type.muted]}>Loading diff…</T>
  return <DiffBlock node={{ type: "diffBlock", n, fold, files, ...(title ? { title } : {}) }} />
}
