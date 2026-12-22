// The Nudge button: asks the agent of an idle workstream for an update. A quiet pill, 44 px tall;
// after a tap it reads "Nudged 00:12" and stays disabled until the hub would take another.

import type { NudgeView, Stale } from "@status-hub/contract"
import { nudgeButton } from "@status-hub/core"
import { createSignal, onCleanup } from "solid-js"
import { nudge } from "../platform.ts"

const TONE = {
  idle: "border-border-strong text-foreground",
  done: "border-border text-muted-foreground",
  problem: "border-agent text-agent-ink",
}

export function NudgeButton(props: {
  workstream: string
  stale: Stale
  nudge: NudgeView | null
  // Called after the hub answers, so the page or Home reads again.
  onDone?: () => void
}) {
  const [now, setNow] = createSignal(Date.now())
  const [busy, setBusy] = createSignal(false)
  const [sent, setSent] = createSignal<NudgeView | null>(null)
  const [error, setError] = createSignal("")
  const tick = setInterval(() => setNow(Date.now()), 15_000)
  onCleanup(() => clearInterval(tick))
  // The newer of what the hub says and what this tap got back.
  const last = () => {
    const mine = sent()
    return mine && (!props.nudge || mine.at >= props.nudge.at) ? mine : props.nudge
  }
  const state = () => nudgeButton(props.stale, last(), now(), busy())

  const tap = async (event: MouseEvent) => {
    // On a Home card the button sits inside the card's link.
    event.preventDefault()
    event.stopPropagation()
    if (state().disabled) return
    setBusy(true)
    setError("")
    try {
      setSent(await nudge(props.workstream))
      props.onDone?.()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setNow(Date.now())
    }
  }

  return (
    <span class="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={state().disabled}
        aria-disabled={state().disabled}
        data-nudge={state().tone}
        onClick={tap}
        class={`inline-flex min-h-11 items-center whitespace-nowrap rounded-pill border bg-transparent px-3.5 text-caption cursor-pointer disabled:cursor-default ${TONE[state().tone]}`}
      >
        {state().label}
      </button>
      {error() ? (
        <span role="alert" class="text-small text-muted-foreground">
          {error()}
        </span>
      ) : null}
    </span>
  )
}
