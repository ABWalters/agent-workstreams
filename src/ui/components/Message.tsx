// An email or chat message the agent wants to send. Approve, edit, reject or skip are drafts that go
// with the page's one Send. Where the agent cannot send, the card opens the user's own app and asks
// whether it was sent. The hub never sends anything.
import type { BlockView, MessageContent, MessageState } from "@status-hub/contract"
import { clock, type MessageDraft } from "@status-hub/core"
import {
  contentOf,
  contentProblem,
  mailto,
  recipient,
  sameContent,
} from "@status-hub/pages/message-text"
import { createSignal, Match, Show, Switch } from "solid-js"
import type { Actions } from "../actions.ts"
import { copyText } from "../copy.ts"
import { Editor, Words } from "./MessageParts.tsx"
import { Button, Icon } from "./ui.tsx"

const LONG_CHARS = 700
const LONG_LINES = 16

export function MessageCard(props: { block: BlockView; actions: Actions }) {
  const spec = () => {
    const i = props.block.interactive
    return i?.type === "message" ? i : undefined
  }
  const state = (): MessageState => {
    const s = spec()
    return (
      props.block.message ?? {
        status: "waiting",
        content: s ? contentOf(s) : { to: "", body: "" },
        edited: false,
      }
    )
  }
  const email = () => spec()?.channel === "email"
  const app = () => (email() ? undefined : spec()?.app)
  const noun = () => (email() ? "Email" : `${app()} message`)
  const draft = () => props.actions.message?.get(props.block) ?? {}
  const set = (patch: MessageDraft) =>
    props.actions.message?.set(props.block, { ...draft(), ...patch })
  const [editing, setEditing] = createSignal(false)
  const [rejecting, setRejecting] = createSignal(false)
  const [note, setNote] = createSignal("")
  const [all, setAll] = createSignal(false)

  const original = () => contentOf(spec() ?? { to: "", body: "" })
  // The text on the card: the decided one, else the user's edit, else the draft.
  const settled = () => ["sent", "rejected", "skipped", "approved"].includes(state().status)
  const shown = () => (settled() ? state().content : (draft().edit ?? state().content))
  const edited = () => !sameContent(shown(), original()) || state().edited
  const old = () => {
    if (state().status === "changed" && !draft().edit) return state().previous
    return !settled() && draft().edit && edited() ? original() : undefined
  }
  const problem = () => contentProblem(email() ? "email" : "chat", shown())
  const long = () =>
    shown().body.length > LONG_CHARS || shown().body.split("\n").length > LONG_LINES
  const theirs = () => spec()?.send === "user" || state().status === "failed"
  const open = () => !!props.actions.message && !props.block.answered
  const decide = (decision: MessageDraft["decision"], extra: MessageDraft = {}) => {
    setEditing(false)
    setRejecting(false)
    set({ decision, ...extra })
  }
  const undo = () => set({ decision: undefined, note: undefined, opened: false })

  const openApp = () => {
    set({ opened: true })
    if (email()) {
      const link = mailto(shown())
      if (!link.full) copyText(shown().body)
      location.href = link.href
      return
    }
    copyText(shown().body)
    const link = spec()?.link
    if (link) window.open(link, "_blank", "noopener")
  }
  const openWords = () => {
    if (email()) return "Open in Mail"
    return spec()?.link ? `Copy and open ${app()}` : `Copy for ${app()}`
  }

  const title = () => {
    if (editing()) return `Editing the ${noun().replace("Email", "email")}`
    const s = state().status
    if (s === "changed") return `${noun()} to approve again`
    if (draft().decision === "approve" || s === "approved") return `${noun()} approved`
    if (open() && theirs()) return `${noun()} for you to send`
    return open() ? `${noun()} to approve` : noun()
  }

  const Secondary = () => (
    <>
      <Button variant="ghost" size="sm" onClick={() => decide("skip")}>
        Skip
      </Button>
      <span class="msg-space" />
      <Button variant="outline" size="sm" onClick={() => setRejecting(true)}>
        Reject
      </Button>
      <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
        Edit
      </Button>
    </>
  )

  return (
    <Show
      when={!["sent", "rejected", "skipped"].includes(state().status)}
      fallback={<Row state={state()} noun={noun()} chat={app()} />}
    >
      <section class="msg-card" aria-label={title()}>
        <div class="flex min-h-6 items-center gap-2 text-small font-medium text-muted-foreground">
          <Icon name={email() ? "mail" : "comment"} class="size-4" />
          {title()}
          <Show when={edited() && !editing() && state().status !== "changed"}>
            <span class="msg-tag">Edited by you</span>
          </Show>
        </div>
        <Show when={state().status === "changed" && open()}>
          <div class="msg-warn">
            <Icon name="alert" class="size-5 shrink-0 text-tone-attention-bar" />
            <div>
              <strong class="block font-semibold text-foreground">
                The agent changed this after you approved it
              </strong>
              Your earlier approval no longer counts. Changes are marked.
            </div>
          </div>
        </Show>
        <Show when={state().status === "failed" && spec()?.failed}>
          {(why) => (
            <div class="msg-warn">
              <Icon name="alert" class="size-5 shrink-0 text-tone-attention-bar" />
              <div>
                <strong class="block font-semibold text-foreground">
                  The agent could not send it
                </strong>
                {why()}
              </div>
            </div>
          )}
        </Show>
        <Show
          when={!editing()}
          fallback={<Editor content={shown()} chat={!email()} onChange={(edit) => set({ edit })} />}
        >
          <Words content={shown()} old={old()} chat={app()} clipped={long() && !all()} />
          <Show when={long()}>
            <button type="button" class="msg-link" onClick={() => setAll(!all())}>
              {all() ? "Show less" : "Show all the text"}
            </button>
          </Show>
        </Show>

        <Switch>
          <Match when={state().status === "approved"}>
            <p class="msg-note">
              <Icon name="check" class="size-4 shrink-0" />
              You approved it at {clock(state().at ?? "")}. With the agent; not marked as sent yet.
            </p>
          </Match>
          <Match when={!open()}>{null}</Match>
          <Match when={draft().decision}>
            {(decision) => (
              <div class="msg-staged">
                <span class="msg-check" data-no={decision() === "approve" ? undefined : ""}>
                  <Icon
                    name={decision() === "reject" ? "x" : decision() === "skip" ? "minus" : "check"}
                    class="size-3.5"
                  />
                </span>
                <div class="min-w-0 flex-1 text-small">
                  <strong class="block font-semibold">{stagedWords(decision(), edited())}</strong>
                  <span class="text-muted-foreground">
                    {draft().note ? `“${draft().note}”` : "Press Send to tell the agent."}
                  </span>
                </div>
                <Button variant="outline" size="sm" onClick={undo}>
                  Undo
                </Button>
              </div>
            )}
          </Match>
          <Match when={editing()}>
            <Show when={problem()}>
              {(text) => <p class="mt-2 text-small text-destructive">{text()}</p>}
            </Show>
            <div class="msg-actions">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(false)
                  set({ edit: undefined })
                }}
              >
                Discard edits
              </Button>
              <span class="msg-space" />
              <Button variant="outline" disabled={!!problem()} onClick={() => setEditing(false)}>
                Done
              </Button>
              <Show when={!theirs()}>
                <Button class="msg-main" disabled={!!problem()} onClick={() => decide("approve")}>
                  Approve with edits
                </Button>
              </Show>
            </div>
          </Match>
          <Match when={rejecting()}>
            <textarea
              class="msg-text mt-4"
              aria-label="What should change?"
              placeholder="What should change? (optional)"
              rows={2}
              value={note()}
              onInput={(e) => setNote(e.currentTarget.value)}
            />
            <div class="msg-actions">
              <span class="msg-space" />
              <Button variant="ghost" size="sm" onClick={() => setRejecting(false)}>
                Cancel
              </Button>
              <Button class="msg-main" onClick={() => decide("reject", { note: note() })}>
                {note().trim() ? "Reject with note" : "Reject"}
              </Button>
            </div>
          </Match>
          <Match when={theirs() && draft().opened}>
            <p class="msg-note">
              <strong class="font-semibold text-foreground">Did you send it?</strong> The agent
              waits for this before it goes on.
            </p>
            <div class="msg-actions">
              <Button variant="outline" onClick={openApp}>
                Open again
              </Button>
              <Button variant="outline" onClick={() => copyText(shown().body)}>
                Copy
              </Button>
              <Button variant="ghost" size="sm" onClick={() => set({ opened: false })}>
                Back
              </Button>
              <span class="msg-space" />
              <Button class="msg-main" onClick={() => decide("sent", { edit: shown() })}>
                Mark as sent
              </Button>
            </div>
          </Match>
          <Match when={theirs()}>
            <p class="msg-note">
              <Icon name="person" class="size-4 shrink-0" />
              The agent cannot send this. You send it from {app() ?? "your mail app"}.
            </p>
            <div class="msg-actions">
              <Secondary />
              <Button class="msg-main" disabled={!!problem()} onClick={openApp}>
                <Icon name="link" class="size-4" />
                {openWords()}
              </Button>
            </div>
            <button type="button" class="msg-link" onClick={() => copyText(shown().body)}>
              Copy the text
            </button>
          </Match>
          <Match when={true}>
            <p class="msg-note">
              <Icon name="agent" class="size-4 shrink-0" />
              If you approve, the agent sends exactly this{" "}
              {email() ? "email, to this address" : "message, to this recipient"}.
            </p>
            <div class="msg-actions">
              <Secondary />
              <Show
                when={!long() || all()}
                fallback={
                  <Button class="msg-main" onClick={() => setAll(true)}>
                    Read it all
                  </Button>
                }
              >
                <Button class="msg-main" disabled={!!problem()} onClick={() => decide("approve")}>
                  {state().status === "changed"
                    ? "Approve new version"
                    : edited()
                      ? "Approve with edits"
                      : "Approve"}
                </Button>
              </Show>
            </div>
            <Show when={approvedBefore(state(), email())}>
              {(previous) => (
                <button
                  type="button"
                  class="msg-link"
                  onClick={() => decide("approve", { edit: previous() })}
                >
                  Use the version I approved
                </button>
              )}
            </Show>
          </Match>
        </Switch>
      </section>
    </Show>
  )
}

function stagedWords(decision: string, edited: boolean): string {
  if (decision === "reject") return "Rejected. It will not be sent."
  if (decision === "skip") return "Skipped. It will not be sent."
  if (decision === "sent") return "Marked as sent"
  return edited ? "Approved with your edits" : "Approved as written"
}

// The earlier approval can be given again, unless it went to another chat recipient.
function approvedBefore(state: MessageState, email: boolean): MessageContent | undefined {
  const previous = state.status === "changed" ? state.previous : undefined
  return previous && (email || previous.to === state.content.to) ? previous : undefined
}

// Sent, rejected and skipped messages take one row each; Show opens the exact text.
function Row(props: { state: MessageState; noun: string; chat?: string }) {
  const [open, setOpen] = createSignal(false)
  const sent = () => props.state.status === "sent"
  const who = () => {
    const r = recipient(props.state.content.to)
    return r.name || r.address
  }
  const headline = () => {
    if (sent()) return `${props.noun} sent to ${who()}`
    return `${props.noun} to ${who()} ${props.state.status}`
  }
  const detail = () => {
    const at = props.state.at ? ` at ${clock(props.state.at)}` : ""
    if (sent()) return props.state.by === "user" ? `You sent it${at}.` : `The agent sent it${at}.`
    if (props.state.status === "skipped") return "Not sent."
    return props.state.note ? `“${props.state.note}”` : "Not sent."
  }
  return (
    <section class="msg-row">
      <span class="msg-check" data-done={sent() ? "" : undefined} data-no={sent() ? undefined : ""}>
        <Icon
          name={sent() ? "check" : props.state.status === "rejected" ? "x" : "minus"}
          class="size-3.5"
        />
      </span>
      <div class="min-w-0">
        <strong class="block font-semibold">{headline()}</strong>
        <p class="text-small text-muted-foreground">
          <Show when={props.state.content.subject}>
            {(subject) => <span class="block">{subject()}</span>}
          </Show>
          {detail()}
        </p>
      </div>
      <button
        type="button"
        class="msg-link"
        aria-expanded={open()}
        onClick={() => setOpen(!open())}
      >
        {open() ? "Hide" : "Show"}
      </button>
      <Show when={open()}>
        <div class="msg-full">
          <Words content={props.state.content} chat={props.chat} />
        </div>
      </Show>
    </section>
  )
}
