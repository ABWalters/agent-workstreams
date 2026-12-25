// Opens the hub's own sign-in pages. `auto` opens them as the screen appears, once.
import { useEffect, useRef, useState } from "react"
import { signIn } from "../../native/auth.ts"

export function useSignIn(origin: string, done: () => void, auto = false) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      if (await signIn(origin)) done()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.")
    }
    setBusy(false)
  }
  const opened = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on arrival
  useEffect(() => {
    if (!auto || opened.current) return
    opened.current = true
    void start()
  }, [])
  return { busy, error, start }
}
