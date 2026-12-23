// Home's composer: a pill, "Start a workstream…", that grows into the shared Composer card. The recipient is the first
// thing in the card, in words, with one tap to change it: a wrong default would send work to the
// wrong agent, so Start stays off until a session is named and visible. The message and the choice
// are a draft, kept in this browser.

import type { KnownSession } from "@status-hub/contract"
import { createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js"
import { Composer } from "./components/Composer.tsx"
import { SessionList } from "./components/SessionList.tsx"
import { Icon } from "./components/ui.tsx"
import type { Field } from "./dictated.ts"
import { connectLive } from "./live.ts"
import { panelSession } from "./panel.ts"
import { OPEN_START } from "./sends.ts"
import { start, state } from "./startDraft.ts"
import { keyboardInset } from "./viewport.ts"

export function StartPill(props: { onSent: () => void }) {
  // In the side panel the recipient is the panel's session: it is named, not picked.
  const session = panelSession()
  const fixed = session !== null
  start.bind(session)
  // Open when an Undo on a page sent the user here.
  const [open, setOpen] = createSignal(sessionStorage.getItem(OPEN_START) === "1")
  sessionStorage.removeItem(OPEN_START)
  const [picking, setPicking] = createSignal(false)
  let field: Field | undefined
  keyboardInset()
  const refetch = () => void start.load()
  refetch()
  // "Hand to a session" on a page arrives with the message already written.
  if (new URLSearchParams(location.search).has("start")) setOpen(true)
  onCleanup(connectLive({ change: refetch, resync: refetch }))

  const draft = () => state().draft
  const sessions = () => state().sessions
  const chosen = () => state().chosen
  const fromDefault = () => state().fromDefault
  const endedChoice = () => state().ended
  const images = () => state().images
  const canStart = () => state().canStart
  const error = () => state().error
  // Undo asks for the pill to open; a pill mounted later does not open for an old request. The
  // memo matters: the state is a new object after every read, the count rarely changes.
  const opens = createMemo(() => state().opens)
  createEffect(on(opens, () => setOpen(true), { defer: true }))
  createEffect(() => {
    if (open()) refetch()
  })

  const pick = (s: KnownSession) => {
    start.pick(s.id)
    setPicking(false)
  }

  const submit = () => {
    if (!start.submit()) return
    setOpen(false)
    props.onSent()
  }

  return (
    <div class="start-dock">
      <div>
        <div class="start-box">
          <Show
            when={open()}
            fallback={
              <button
                type="button"
                onClick={() => {
                  setOpen(true)
                  queueMicrotask(() => field?.focus())
                }}
                class="flex h-14 w-full items-center gap-2 rounded-pill border border-border bg-card pl-5 pr-4 text-left shadow-float cursor-pointer"
              >
                <span
                  class={`min-w-0 flex-1 truncate text-body ${draft().text ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {draft().text || "Start a workstream…"}
                </span>
                <Show when={!fixed && chosen()}>
                  {(s) => (
                    <span class="hidden max-w-40 truncate text-caption text-muted-foreground sm:inline">
                      To {s().title}
                    </span>
                  )}
                </Show>
                <Icon name="plus" class="text-muted-foreground" />
              </button>
            }
          >
            <Composer
              label="Start a workstream"
              placeholder="What should the agent work on?"
              rows={3}
              autofocus
              scope={null}
              text={draft().text}
              onText={start.setText}
              images={images()}
              onImages={start.setImages}
              fieldRef={(el) => (field = el)}
              onVoiceSend={() => submit()}
              header={
                <Show
                  when={!fixed}
                  fallback={
                    <p class="border-b border-border px-1 pb-2 text-small break-words text-muted-foreground">
                      To <b class="font-semibold text-foreground">{chosen()?.title ?? "…"}</b>
                    </p>
                  }
                >
                  <button
                    type="button"
                    aria-expanded={picking()}
                    aria-label={`To ${chosen()?.title ?? "nobody yet"}. Change`}
                    onClick={() => setPicking(!picking())}
                    class={`flex min-h-12 w-full items-center gap-3 rounded-md border px-3 text-left cursor-pointer ${
                      chosen() ? "border-border-strong" : "border-agent"
                    }`}
                  >
                    <span class="text-small text-muted-foreground">To</span>
                    <span class="min-w-0 flex-1">
                      <Show
                        when={chosen()}
                        fallback={
                          <span class="block truncate text-ui font-semibold text-agent-ink">
                            {endedChoice() ? `${endedChoice()?.title} has ended. ` : ""}Choose a
                            session
                          </span>
                        }
                      >
                        {(s) => (
                          <>
                            <span class="block truncate text-ui font-semibold text-foreground">
                              {s().title}
                            </span>
                            <span class="block truncate text-caption text-muted-foreground">
                              {s().project || "no folder"}
                              {fromDefault() ? " · last used" : ""}
                            </span>
                          </>
                        )}
                      </Show>
                    </span>
                    <span class="inline-flex items-center gap-1 text-small font-medium text-foreground">
                      Change <Icon name="down" class="size-3.5" />
                    </span>
                  </button>
                  <Show when={picking()}>
                    <div class="mt-2">
                      <SessionList
                        sessions={sessions()}
                        selected={chosen()?.id ?? null}
                        onPick={pick}
                      />
                    </div>
                  </Show>
                </Show>
              }
              notice={
                <Show when={error()}>
                  <p class="mt-2 text-small text-destructive">{error()}</p>
                </Show>
              }
              secondary={
                <button
                  type="button"
                  class="inline-flex h-11 shrink-0 items-center rounded-pill px-3 text-small font-semibold text-muted-foreground cursor-pointer hover:text-foreground"
                  onClick={() => setOpen(false)}
                >
                  Close
                </button>
              }
              primary={{
                label: "Start",
                icon: "up",
                tone: "agent",
                disabled: !canStart(),
                onClick: () => submit(),
              }}
            />
          </Show>
        </div>
      </div>
    </div>
  )
}
