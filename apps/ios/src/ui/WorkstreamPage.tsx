// A workstream's page: the native one when Settings says so, else the hub's web page. "Open web
// version" on the native one switches this visit to the web.
import { useState } from "react"
import { NativeWorkstream } from "../page/NativeWorkstream.tsx"
import { useHub, useStore } from "./hub.tsx"
import { PageView } from "./PageView.tsx"

type Props = {
  id: string
  title?: string
  onHome: () => void
  onPage: (id: string) => void
  onReading?: (reading: boolean) => void
}

export function WorkstreamPage({ id, onReading, ...props }: Props) {
  const native = useStore(useHub().nativePage)
  const [web, setWeb] = useState<string | null>(null)
  if (native && web !== id) {
    return <NativeWorkstream key={id} id={id} {...props} onWeb={() => setWeb(id)} />
  }
  return <PageView path={`/w/${id}`} {...(onReading ? { onReading } : {})} {...props} />
}
