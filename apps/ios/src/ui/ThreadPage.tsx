// A thread's page: the native one, or the hub's web page when Settings turns the native one off.
import { NativeThread } from "../page/NativeThread.tsx"
import { useHub, useStore } from "./hub.tsx"
import { PageView } from "./PageView.tsx"

type Props = {
  id: string
  title?: string
  onHome: () => void
  onPage: (id: string) => void
  onReading?: (reading: boolean) => void
}

export function ThreadPage({ id, onReading, ...props }: Props) {
  const native = useStore(useHub().nativePage)
  const reading = onReading ? { onReading } : {}
  if (native) return <NativeThread key={id} id={id} {...props} {...reading} />
  return <PageView path={`/thread/${id}`} {...reading} {...props} />
}
