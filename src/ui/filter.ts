// The session filter as the open views see it, so a thread page beside the list follows a change.
import { initialSessions } from "@threadwrangler/core"
import { createSignal } from "solid-js"
import { storage } from "./platform.ts"

const read = () => initialSessions(location.search, storage)

const [version, setVersion] = createSignal(0)

export const chosenSessions = () => {
  version()
  return read()
}
export const filterChanged = () => setVersion((n) => n + 1)
