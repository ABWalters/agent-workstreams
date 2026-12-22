// Shown only inside the native app: the way to point it at another hub. The app confirms itself.
import { createSignal, Show } from "solid-js"
import { can, onNative, request } from "../native.ts"

export function AppSettings() {
  const [shown, setShown] = createSignal(false)
  onNative(() => setShown(can("hub-settings")))
  return (
    <Show when={shown()}>
      <button
        type="button"
        class="mt-6 min-h-11 text-small text-muted-foreground underline"
        onClick={() => void request("hub.change")}
      >
        Change hub address
      </button>
    </Show>
  )
}
