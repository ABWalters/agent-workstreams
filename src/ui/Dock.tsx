// The bottom bar: the shared Composer (message box, image and mic tools) with one primary action.
// It works like a capsule foot: the rightmost button (the CTA) changes with the state and keeps its
// place, and a quiet second action grows beside it while questions remain: Send what is staged, or
// Answer once you have replied and the way on leads. The
// state is `barState` (bar.ts): Answer N → Next (+ Send) → Send → Next: <thread> → Back to
// Home. The keyboard lifts it. A finished page has no reply field: only the way on, as a capsule.

import {
  type BarKind,
  type ComposerModel,
  homeWords,
  type NextThread,
  replyBar,
  sendTip,
} from "@threadwrangler/core"
import { createEffect, createMemo, on, Show } from "solid-js"
import { uploadsBlocked } from "./attachments.ts"
import { Composer } from "./components/Composer.tsx"
import { Icon } from "./components/ui.tsx"
import type { Drafts } from "./drafts.ts"
import { blurIn, press } from "./motion.ts"
import { homeHref, pageHref } from "./panel.ts"

const TONE = {
  accent: "bg-agent text-agent-foreground",
  ink: "bg-primary text-primary-foreground",
  off: "text-muted-foreground",
} as const

const CTA =
  "inline-flex h-11 min-w-0 items-center justify-center gap-2 rounded-pill text-ui font-semibold no-underline transition-opacity hover:opacity-90"

export function Dock(props: {
  hidden?: boolean
  drafts: Drafts
  sending: boolean
  // The one primary action and its words (the core decides; the app's composer reads the same).
  model: ComposerModel
  // The next thread that needs you, for the Next and Back to Home actions.
  next: NextThread | null
  // Nothing is open on this page, so "All clear" is true of it.
  clear: boolean
  // The thread is finished: the way on is "Done · back to Home".
  finished?: boolean
  // Jumps to the first open question.
  onAnswer: () => void
  onSend: () => void
  // Opens the list of every pending comment (touch).
  onPending?: () => void
}) {
  const counts = () => props.drafts.counts()
  let cta: HTMLElement | undefined
  // A change of what the primary action is blurs the new one in; a change of count does not.
  // `state` is a new object on every keystroke, so the effect follows the memoized kind.
  const kind = createMemo((): BarKind => props.model.kind)
  createEffect(
    on(
      kind,
      () => {
        if (cta) blurIn(cta)
      },
      { defer: true },
    ),
  )
  const chip =
    "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-dashed border-border-strong bg-muted px-3 text-caption text-foreground"
  // With a reply field the row is narrow: the app's short words (the core's), and the full ones for a
  // screen reader.
  const short = createMemo(() =>
    replyBar({ model: props.model }, counts(), {
      text: props.drafts.state().reply.trim() !== "",
      pictures: props.drafts.state().replyImages.length,
    }),
  )
  const line = () => {
    const said = short().line
    // Pending comments already have their chip.
    return said && !said.comments ? said.words : null
  }
  const home = () => homeWords(!!props.finished, props.clear)
  const tone = () => TONE[props.model.tone]
  const press1 = (e: MouseEvent) => press(e.currentTarget as HTMLElement)
  // Send with a message and nothing to say beside it is a round arrow.
  const bare = () => !short().primary.word && short().primary.count === null
  const actions = (own: () => boolean) => {
    // A picture still uploading in any composer of the page (an Ask's own answer too) holds the Send.
    const blocked = () => own() || uploadsBlocked(props.drafts.thread)
    return (
      <>
        <Show when={short().also}>
          {(also) => {
            const sends = () => also().action === "send"
            return (
              <button
                type="button"
                data-slot="second"
                class="ml-1 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-pill border border-border-strong px-3 text-ui font-semibold text-foreground hover:bg-muted disabled:opacity-45"
                aria-label={also().label}
                title={sends() ? sendTip(counts()) : undefined}
                disabled={sends() && (props.sending || blocked())}
                onClick={() => (sends() ? props.onSend() : props.onAnswer())}
              >
                <Show when={also().count !== null}>
                  <span class="tabular-nums">{also().count}</span>
                </Show>
                <Icon name={sends() ? "up" : "down"} class="size-3.5" />
              </button>
            )
          }}
        </Show>
        <Show
          when={kind() === "next" || kind() === "home"}
          fallback={
            <button
              ref={(el) => (cta = el)}
              type="button"
              data-slot="go"
              class={`${CTA} ml-1 shrink-0 ${tone()} disabled:opacity-100 ${bare() ? "w-11" : "px-4"}`}
              aria-label={short().primary.label}
              disabled={
                props.model.primary.disabled || props.sending || (kind() === "send" && blocked())
              }
              title={kind() === "send" ? sendTip(counts()) : undefined}
              onClick={(e) => {
                press1(e)
                if (kind() === "send") props.onSend()
                else props.onAnswer()
              }}
            >
              {short().primary.word}
              <Show when={short().primary.count !== null}>
                <span
                  class={`rounded-pill px-2 text-caption font-semibold tabular-nums ${kind() === "answer" ? "bg-agent-foreground text-agent" : "bg-primary-foreground text-primary"}`}
                >
                  {short().primary.count}
                </span>
              </Show>
              <Icon
                name={kind() === "send" ? "up" : "down"}
                class={bare() ? "size-5" : "size-3.5"}
              />
            </button>
          }
        >
          <Show
            when={kind() === "next" ? props.next : null}
            fallback={
              <a
                ref={(el) => (cta = el)}
                href={homeHref()}
                data-slot="go"
                aria-label={
                  props.clear && !props.finished ? "All clear. Back to Home" : "Back to Home"
                }
                class={`${CTA} px-4 ${props.model.reply ? "ml-1 shrink-0" : "flex-1"} ${tone()}`}
                onClick={press1}
              >
                <span class="whitespace-nowrap">
                  <span class="sm:hidden">{home().short}</span>
                  <span class="hidden sm:inline">{home().long}</span>
                </span>
              </a>
            }
          >
            {(next) => {
              const plural = () => (next().needs === 1 ? "needs" : "need")
              return (
                <a
                  ref={(el) => (cta = el)}
                  href={pageHref(next().id)}
                  data-slot="go"
                  title="Next (Shift+N)"
                  aria-label={
                    next().needs > 0
                      ? `Next: ${next().title}, ${next().needs} ${plural()} you`
                      : `Next: ${next().title}`
                  }
                  class={`${CTA} px-4 ${props.model.reply ? "ml-1 min-w-0 max-w-2/3" : "flex-1"} ${tone()}`}
                  onClick={press1}
                >
                  <span class="min-w-0 flex-1 truncate">Next</span>
                  <Show when={next().needs > 0}>
                    <span class="shrink-0 whitespace-nowrap text-caption font-medium tabular-nums opacity-90">
                      <span class="sm:hidden">{next().needs}</span>
                      <span class="hidden sm:inline">
                        · {next().needs} {plural()} you
                      </span>
                    </span>
                  </Show>
                  <Icon name="chev" class="size-4 shrink-0" />
                </a>
              )
            }}
          </Show>
        </Show>
      </>
    )
  }
  const capsule =
    "flex h-13 items-center gap-1 rounded-pill border border-border bg-card p-1 pl-3 shadow-float"
  return (
    <div data-bar data-kind={kind()} classList={{ hidden: props.hidden }}>
      <Show when={props.model.reply} fallback={<div class={capsule}>{actions(() => false)}</div>}>
        <Composer
          label="Reply to the agent"
          placeholder={props.drafts.state().replyImages.length > 0 ? "Message…" : "Reply…"}
          notice={
            <Show when={line()}>
              {(words) => <p class="px-3 py-1 text-small text-muted-foreground">{words()}</p>}
            </Show>
          }
          scope={props.drafts.thread}
          text={props.drafts.state().reply}
          onText={(text) => props.drafts.setReply(text)}
          images={props.drafts.state().replyImages}
          onImages={(names) => props.drafts.setReplyImages(names)}
          enterSends
          row
          onVoiceSend={() => {
            // The page's one Send: the reply with whatever is staged.
            if (!props.sending && !uploadsBlocked(props.drafts.thread)) props.onSend()
          }}
          onSubmit={() => {
            if (kind() === "send" && !props.model.primary.disabled && !props.sending) props.onSend()
          }}
          header={
            <Show when={counts().comments > 0}>
              <div class="mb-1 px-1.5 pt-1">
                <Show
                  when={props.onPending}
                  fallback={
                    <span class={chip}>
                      <Icon name="comment" class="size-3.5" />
                      {counts().comments} pending
                    </span>
                  }
                >
                  <button type="button" class={chip} onClick={() => props.onPending?.()}>
                    <Icon name="comment" class="size-3.5" />
                    {counts().comments} pending
                  </button>
                </Show>
              </div>
            </Show>
          }
          actions={({ blocked }) => actions(blocked)}
        />
      </Show>
    </div>
  )
}
