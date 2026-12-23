// The card for a "start a workstream" message, at the top of Home until the agent creates the
// workstream (then Home shows that workstream's card instead). Sent at once (Undo is in the
// snackbar), no workstream yet. Not delivered: try again, or send to another session.

import type { RequestView } from "@status-hub/contract"
import { clock, requestModel } from "@status-hub/core"
import { createResource, createSignal, onCleanup, onMount, Show } from "solid-js"
import { panelSession } from "../panel.ts"
import { transport } from "../platform.ts"
import { start } from "../startDraft.ts"
import { Pictures } from "./Pictures.tsx"
import { SentGlyph } from "./SentGlyph.tsx"
import { SessionList } from "./SessionList.tsx"
import { Button, Card } from "./ui.tsx"

export function RequestCard(props: { request: RequestView }) {
  const r = () => props.request
  const [now, setNow] = createSignal(Date.now())
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [choosing, setChoosing] = createSignal(false)
  const [sessions] = createResource(choosing, (open) =>
    open ? transport.getSessions() : undefined,
  )
  const model = () => requestModel(r(), now())
  const gone = () => model().gone
  const stale = () => model().stale

  onMount(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    onCleanup(() => clearInterval(timer))
  })

  const act = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card id={`request-${r().id}`} class="p-5">
      <Show when={r().unsent}>
        <div class="flex min-w-0 items-center gap-3">
          <SentGlyph failed />
          <h3 class="min-w-0 font-serif text-heading font-medium text-foreground">
            Not sent yet. <span class="text-muted-foreground">No connection.</span>
          </h3>
        </div>
        <Message request={r()} />
        <div class="mt-4 flex gap-2">
          <Button variant="agent" size="sm" onClick={() => void start.flush()}>
            Try now
          </Button>
          <Button variant="outline" size="sm" onClick={() => void start.undo(r().id)}>
            Edit
          </Button>
        </div>
      </Show>

      <Show when={!r().unsent && (r().state === "held" || r().state === "waiting")}>
        <div class="flex items-center gap-3">
          <SentGlyph />
          <h3 class="font-serif text-heading font-medium text-foreground">
            {model().fact} <span class="text-muted-foreground">{model().context}</span>
          </h3>
        </div>
        <Message request={r()} />
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p class="flex items-center gap-2 text-small text-muted-foreground">
            <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
            {r().state === "held"
              ? "Waiting for it to start the workstream"
              : `Delivered to the session at ${clock(r().sentAt ?? r().at)}`}
          </p>
          <Show when={stale()}>
            <div class="flex gap-2">
              <Button
                size="sm"
                disabled={busy() || gone()}
                onClick={() => void act(() => transport.retryRequest(r().id))}
              >
                Send again
              </Button>
              <Show when={panelSession() === null}>
                <Button variant="outline" size="sm" onClick={() => setChoosing(true)}>
                  Send to another session
                </Button>
              </Show>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={r().state === "undelivered"}>
        <div class="flex min-w-0 items-center gap-3">
          <SentGlyph failed />
          <h3 class="min-w-0 font-serif text-heading font-medium text-foreground">
            {model().fact} <span class="text-muted-foreground">{model().context}</span>
          </h3>
        </div>
        <Message request={r()} />
        <div class="mt-4 flex flex-wrap gap-2">
          <Show when={!gone()}>
            <Button
              variant="agent"
              size="sm"
              disabled={busy()}
              onClick={() => void act(() => transport.retryRequest(r().id))}
            >
              Try again
            </Button>
          </Show>
          <Show when={panelSession() === null}>
            <Button variant="outline" size="sm" onClick={() => setChoosing(true)}>
              Send to another session
            </Button>
          </Show>
        </div>
      </Show>

      <Show when={choosing() && sessions()}>
        {(list) => (
          <div class="mt-4">
            <SessionList
              sessions={list().sessions}
              selected={null}
              onPick={(s) => {
                setChoosing(false)
                void act(() => transport.retryRequest(r().id, s.id))
              }}
            />
          </div>
        )}
      </Show>
      <Show when={error()}>
        <p class="mt-3 text-small text-destructive">{error()}</p>
      </Show>
    </Card>
  )
}

function Message(props: { request: RequestView }) {
  return (
    <div class="mt-4 border-t border-border pt-3">
      <p class="text-small text-muted-foreground">
        To <span class="font-semibold text-foreground">{props.request.toTitle}</span>
      </p>
      <Show when={props.request.text}>
        <p class="mt-1 line-clamp-2 text-body text-foreground">{props.request.text}</p>
      </Show>
      <Pictures scope={null} names={props.request.images} />
    </div>
  )
}
