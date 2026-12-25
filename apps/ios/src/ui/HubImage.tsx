// A picture from the hub. A hosted hub wants the sign-in token on the request.
import { useEffect, useMemo, useState } from "react"
import { Image, type ImageProps, View } from "react-native"
import { useHub } from "./hub.tsx"

export type Source = { uri: string; headers?: Record<string, string> }

// How often a mounted source looks for a newer token. Under the session's renewal margin, so a
// picture opened late still carries a live one.
const CHECK_MS = 30_000

// Undefined until the token is at hand; at once on a local hub. `pin` keeps the first one, for
// what would start over if its source changed.
export function useHubSource(uri: string, { pin = false } = {}): Source | undefined {
  const { session } = useHub()
  const [signed, setSigned] = useState<Source>()
  const plain = useMemo(() => ({ uri }), [uri])
  useEffect(() => {
    if (!session) return
    let live = true
    const sign = () =>
      void session.headers(uri).then((headers) => {
        if (!live) return
        setSigned((was) =>
          was?.uri === uri && was.headers?.authorization === headers.authorization
            ? was
            : { uri, headers },
        )
      })
    sign()
    const timer = pin ? undefined : setInterval(sign, CHECK_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [session, uri, pin])
  if (!session) return plain
  return signed?.uri === uri ? signed : undefined
}

export function HubImage({ uri, ...props }: Omit<ImageProps, "source"> & { uri: string }) {
  const source = useHubSource(uri)
  if (!source) return <View style={props.style} />
  return <Image {...props} source={source} />
}
