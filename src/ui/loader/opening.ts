// The core's opening (packages/core/src/opening.ts) over this browser.
import { createOpening } from "@threadwrangler/core"
import { onCleanup, onMount } from "solid-js"
import { useStore } from "../useStore.ts"

export function createPageOpening() {
  const opening = createOpening({ offline: () => navigator.onLine === false })
  const state = useStore(opening)
  onMount(() => onCleanup(opening.dispose))
  return { ...opening, state }
}
