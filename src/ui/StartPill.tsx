// Home's composer: a pill, "Start a workstream…", that grows into the shared Composer card. The recipient is the first
// thing in the card, in words, with one tap to change it: a wrong default would send work to the
// wrong agent, so Start stays off until a session is named and visible. The message and the choice
// are a draft, kept in this browser.
import { createEffect, createResource, createSignal, on, onCleanup, Show } from "solid-js"
import type { KnownSession } from "../shared/types.ts"
import { Composer } from "./components/Composer.tsx"
import { SessionList } from "./components/SessionList.tsx"
import { Icon } from "./components/ui.tsx"
import { getSessions, postRequest } from "./compose-api.ts"
import type { Field } from "./dictated.ts"
import { connectLive } from "./live.ts"
import { selectable } from "./sessionPicker.ts"
import { draft, setDraft, wantOpen } from "./startDraft.ts"
import { keyboardInset } from "./viewport.ts"

export function StartPill(props: { onSent: () => void }) {
  const [open, setOpen] = createSignal(false)
  const [picking, setPicking] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [data, { refetch }] = createResource(getSessions)
  let field: Field | undefined
  keyboardInset()
  onCleanup(connectLive({ change: () => void refetch(), resync: () => void refetch() }))

  const sessions = (): KnownSession[] => data()?.sessions ?? []
  // The draft's choice if that session can still be chosen, else the last one used.
  const chosen = (): KnownSession | undefined => {
    const id = draft().to
    const own = sessions().find((s) => s.id === id)
    if (own && selectable(own)) return own
    if (id) return undefined
    return sessions().find((s) => s.id === data()?.lastUsed && selectable(s))
  }
  const fromDefault = () => chosen() !== undefined && chosen()?.id === data()?.lastUsed
  const endedChoice = () => sessions().find((s) => s.id === draft().to && !selectable(s))
  const images = () => draft().images ?? []
  const canStart = () =>
    !!chosen() && (draft().text.trim().length > 0 || images().length > 0) && !busy()
  // Undo asks for the pill to open; a pill mounted later does not open for an old request.
  createEffect(
    on(
      wantOpen,
      () => {
        setOpen(true)
      },
      { defer: true },
    ),
  )
  createEffect(() => {
    if (open()) void refetch()
  })

  const pick = (s: KnownSession) => {
    setDraft({ ...draft(), to: s.id })
    setPicking(false)
  }

  const start = async () => {
    const to = chosen()
    if (!to || !canStart()) return
    setBusy(true)
    setError(null)
    try {
      await postRequest({
        to: to.id,
        text: draft().text.trim(),
        ...(images().length > 0 ? { images: images() } : {}),
      })
      // The choice stays: it is the last session used.
      setDraft({ text: "", to: to.id })
      setOpen(false)
      props.onSent()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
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
                <Show when={chosen()}>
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
              onText={(text) => setDraft({ ...draft(), text })}
              images={images()}
              onImages={(names) => setDraft({ ...draft(), images: names })}
              fieldRef={(el) => (field = el)}
              header={
                <>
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
                </>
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
                onClick: () => void start(),
              }}
            />
          </Show>
        </div>
      </div>
    </div>
  )
}
