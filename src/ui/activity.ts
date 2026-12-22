// Whether the Activity card is open. The Needs-you sliver reads it: it steps aside while the card is up.
import { createSignal } from "solid-js"

export const [activityOpen, setActivityOpen] = createSignal(false)
