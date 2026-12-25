// A picture from the hub. A hosted hub wants the sign-in token on the request.
import { useEffect, useMemo, useState } from "react"
import { Image, type ImageProps, View } from "react-native"
import { useHub } from "./hub.tsx"

export type Source = { uri: string; headers?: Record<string, string> }

// Undefined until the token is at hand; at once on a local hub.
export function useHubSource(uri: string): Source | undefined {
  const { session } = useHub()
  const [signed, setSigned] = useState<Source>()
  const plain = useMemo(() => ({ uri }), [uri])
  useEffect(() => {
    let live = true
    void session?.headers(uri).then((headers) => live && setSigned({ uri, headers }))
    return () => {
      live = false
    }
  }, [session, uri])
  if (!session) return plain
  return signed?.uri === uri ? signed : undefined
}

export function HubImage({ uri, ...props }: Omit<ImageProps, "source"> & { uri: string }) {
  const source = useHubSource(uri)
  if (!source) return <View style={props.style} />
  return <Image {...props} source={source} />
}
