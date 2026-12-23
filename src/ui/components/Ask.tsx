// One Ask: a serif question, options as rows, and a last row for a typed answer. A single Ask is a card of
// its own. An Asks group is one card that shows one numbered question at a time: a step strip on top
// Back and Next in the foot, and keys and swipes to move. After the last question the page's own Send
// takes the batch. An answered question collapses to one row (check, question, answer) that opens read-only.
// Choosing only sets a draft on the page; a chat card alone has a Send button of its own.

import type { AskSpec, BlockView, Interactive } from "@status-hub/contract"
import { fingerprintOf } from "@status-hub/contract"
import { createSignal, For, type JSX, onCleanup, onMount, Show } from "solid-js"
import type { Actions } from "../actions.ts"
import { ASK_SELECT, type Changed, createAskSelection } from "../ask-selection.ts"
import { askKeyIntent, type KeyZone, stepLabel } from "../ask-stack.ts"
import { AskSteps, panelId, type Step, tabId } from "./AskSteps.tsx"
import { Composer } from "./Composer.tsx"
import { Button, Card, Icon } from "./ui.tsx"

type Ask = Extract<Interactive, { type: "ask" }>
type Stack = Extract<Interactive, { type: "asks" }>

// A swipe is a horizontal drag this far, and this much more across than down. Touch only.
const SWIPE_PX = 48
const SWIPE_RATIO = 1.5
// Inside these a drag is not a swipe: a field, a select, code or a table that may scroll.
const NO_SWIPE = "input,textarea,select,pre,table,[data-noswipe]"

export function AskBlock(props: { block: BlockView; ask: Ask; actions: Actions }) {
  return (
    <Show
      when={!props.block.answered}
      fallback={
        <Card class="px-5 py-3" id={`ask-${props.block.id}`}>
          <AnswerRow block={props.block} ask={props.ask} actions={props.actions} />
        </Card>
      }
    >
      <Card class="p-5" id={`ask-${props.block.id}`}>
        <div class="flex items-center gap-2 text-ui font-medium text-muted-foreground">
          <Icon name="question" class="size-3.5" /> Question for you
        </div>
        <AskBody block={props.block} ask={props.ask} actions={props.actions} />
      </Card>
    </Show>
  )
}

export function AskStack(props: { block: BlockView; stack: Stack; actions: Actions }) {
  let root: HTMLDivElement | undefined
  const page = () => props.actions.page === true
  const asks = () => props.stack.asks
  const total = () => asks().length
  const view = (id: string) => props.actions.answer(props.block, id)
  const sent = (id: string) => view(id).locked
  const drafted = (id: string) => view(id).draft
  const sel = createAskSelection({
    blockId: props.block.id,
    questions: () => asks().map((a) => ({ id: a.id, question: a.question })),
    fingerprint: (id) => fingerprintOf(props.block, id),
    drafted,
    sent,
  })
  const sentCount = () => asks().filter((a) => sent(a.id)).length
  const readyCount = () => asks().filter((a) => sent(a.id) || drafted(a.id)).length
  const allSent = () => sentCount() === total()
  // A chat card with every question sent collapses to the summary list.
  const collapsed = () => !page() && allSent()
  const lastId = () => asks().at(-1)?.id
  const firstId = () => asks()[0]?.id

  const steps = (): Step[] => {
    const list = asks().map((a, i): Step => {
      const state = sel.stateOf(a.id)
      const changed = sel.changed()[a.id] !== undefined
      return {
        id: a.id,
        number: i + 1,
        state,
        changed,
        label: stepLabel({ number: i + 1, total: total(), question: a.question, state, changed }),
      }
    })
    return list
  }

  // Focus goes to the selected question's option after a key move or an edge jump, never after a tap.
  const focusPanel = () => {
    const checked = root?.querySelector<HTMLElement>(
      '[role="radio"][aria-checked="true"], [role="checkbox"][aria-checked="true"]',
    )
    const first = root?.querySelector<HTMLElement>('[role="radio"], [role="checkbox"]')
    const tab = root?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    ;(checked ?? first ?? tab)?.focus()
  }
  const focusLater = () => queueMicrotask(focusPanel)

  const pick = (index: number) => {
    const id = sel.selected()
    const ask = asks().find((a) => a.id === id)
    const option = ask?.options[index]
    if (!ask || !option || view(id).locked) return
    props.actions.pick(props.block, option.id, ask.multi, id)
  }

  // With nothing left to answer, the way on is the page's Send in the bottom bar.
  const focusSend = () => {
    if (page()) document.querySelector<HTMLElement>('[data-slot="go"]')?.focus()
  }

  // The last question's forward button: back round to a question still open, else on to Send.
  const forward = () => {
    const id = sel.selected()
    if (id !== lastId()) return { label: "Next", run: () => sel.step(1) }
    const open = page() ? sel.nextOpenFrom(id) : null
    if (open) return { label: "Next open", run: () => sel.select(open) }
    if (page() && drafted(id)) return { label: "To Send", run: focusSend }
    return { label: "Next", run: undefined }
  }

  // Keys sit on the card, not the window. A field keeps its own keys; Esc leaves it.
  const onKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement
    const id = sel.selected()
    const intent = askKeyIntent(
      {
        key: e.key,
        altKey: e.altKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        isComposing: e.isComposing,
      },
      zoneOf(target),
      asks().find((a) => a.id === id)?.options.length ?? 0,
    )
    if (!intent) return
    e.preventDefault()
    switch (intent.type) {
      case "step":
        if (sel.step(intent.delta)) focusLater()
        break
      case "pick":
        pick(intent.index)
        break
      case "other":
        openOther()
        break
      case "nextOpen": {
        const to = sel.nextOpenFrom(id)
        if (!to) focusSend()
        else if (sel.select(to)) focusLater()
        break
      }
      case "leave":
        target.blur()
        focusLater()
        break
    }
  }

  // Opens the typed answer of the selected question, as a click on its row does.
  const openOther = () => root?.querySelector<HTMLButtonElement>("[data-other]")?.click()

  // A touch drag steps the question. Only a touch: a mouse drag selects text.
  let swipe: { x: number; y: number; ignore: boolean } | null = null
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return
    const target = e.target as HTMLElement
    swipe = { x: e.clientX, y: e.clientY, ignore: target.closest(NO_SWIPE) !== null }
  }
  const onUp = (e: PointerEvent) => {
    const s = swipe
    swipe = null
    if (!s || s.ignore) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > SWIPE_RATIO * Math.abs(dy)) {
      sel.step(dx < 0 ? 1 : -1)
    }
  }

  // An edge-tab jump names one question: select it and focus its first option.
  onMount(() => {
    const jump = (e: Event) => {
      const detail = (e as CustomEvent<{ block: string; question?: string }>).detail
      if (detail.block !== props.block.id || !detail.question) return
      sel.select(detail.question)
      focusLater()
    }
    document.addEventListener(ASK_SELECT, jump)
    onCleanup(() => document.removeEventListener(ASK_SELECT, jump))
  })

  return (
    <Card class={collapsed() ? "px-5 py-3" : "p-5"} id={`ask-${props.block.id}`}>
      <div class="flex items-center gap-2 text-ui font-medium text-muted-foreground">
        <Show when={!collapsed()}>
          <Icon name="question" class="size-3.5" />
        </Show>
        {props.stack.title || "Questions for you"}
        <span class="tabular-nums">
          · {page() ? `${readyCount()} of ${total()} ready` : `${sentCount()} of ${total()} sent`}
        </span>
        <Show when={allSent()}>
          <Icon name="check" class="size-3.5 text-foreground" />
        </Show>
      </div>
      <Show
        when={!collapsed()}
        fallback={
          <ol class="mt-2 flex flex-col">
            <For each={asks()}>
              {(ask) => (
                <li class="border-t border-border first:border-t-0">
                  <AnswerRow
                    block={props.block}
                    ask={ask}
                    question={ask.id}
                    actions={props.actions}
                  />
                </li>
              )}
            </For>
          </ol>
        }
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: keys are read on the card; the tabs, radios and buttons inside are the controls */}
        <div ref={root} onKeyDown={onKey}>
          <AskSteps
            blockId={props.block.id}
            steps={steps()}
            current={sel.selected()}
            onPick={(id) => sel.select(id)}
          />
          <div
            id={panelId(props.block.id)}
            role="tabpanel"
            aria-labelledby={tabId(props.block.id, sel.selected())}
            tabIndex={-1}
            onPointerDown={onDown}
            onPointerUp={onUp}
            class="mt-4 touch-pan-y"
          >
            <Show when={sel.selected()} keyed>
              {(id) => (
                <QuestionPanel
                  block={props.block}
                  stack={props.stack}
                  id={id}
                  number={asks().findIndex((a) => a.id === id) + 1}
                  total={total()}
                  actions={props.actions}
                  changed={sel.changed()[id]}
                  motion={sel.moved() ? sel.dir() : undefined}
                />
              )}
            </Show>
          </div>
          <div class="mt-4 flex items-center justify-between gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={sel.selected() === firstId()}
              onClick={() => sel.step(-1)}
            >
              <Icon name="back" class="size-3.5" /> Back
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={forward().run === undefined}
              onClick={() => forward().run?.()}
            >
              {forward().label}
              <Icon name="chev" class="size-3.5" />
            </Button>
          </div>
        </div>
      </Show>
      <p class="sr-only" aria-live="polite">
        {sel.announce()}
      </p>
    </Card>
  )
}

// The question on screen: its number, a changed mark when its wording or version moved while the
// user was on it, and the one-question body. A new question slides in from the side it came from.
function QuestionPanel(props: {
  block: BlockView
  stack: Stack
  id: string
  number: number
  total: number
  actions: Actions
  changed?: Changed
  motion?: "fwd" | "back"
}) {
  const ask = () => props.stack.asks.find((a) => a.id === props.id)
  const drafted = () => props.actions.answer(props.block, props.id).draft
  return (
    <Show when={ask()}>
      {(a) => (
        <div class={props.motion ? `ask-in-${props.motion}` : ""}>
          <p class="text-caption font-medium text-muted-foreground">
            Question {props.number} of {props.total}
          </p>
          <Show when={props.changed}>
            {(c) => (
              <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small text-muted-foreground">
                <span class="inline-flex h-6 items-center gap-1.5 rounded-pill bg-agent-soft px-2.5 text-caption font-medium text-agent-ink">
                  <span aria-hidden="true" class="size-2 rounded-full bg-agent" />
                  Changed
                </span>
                <Show when={c().was !== a().question}>
                  <span>
                    was <s>{c().was}</s>
                  </span>
                </Show>
                <Show when={c().hadDraft && !drafted()}>
                  <span>Your pick was cleared.</span>
                </Show>
              </div>
            )}
          </Show>
          <AskBody block={props.block} ask={a()} question={props.id} actions={props.actions} />
        </div>
      )}
    </Show>
  )
}

// Where a key came from: a field, an option, the step strip, or the rest of the card.
function zoneOf(el: HTMLElement): KeyZone {
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return "text"
  if (el.closest('[role="radio"], [role="checkbox"]')) return "option"
  if (el.closest('[role="tablist"]')) return "strip"
  return "card"
}

// An answered question in one row: a check, the question muted, the answer in medium weight, and the
// free text when the user wrote any. A click opens it read-only, with the chosen option marked.
export function AnswerRow(props: {
  block: BlockView
  ask: AskSpec
  question?: string
  actions: Actions
}) {
  const [open, setOpen] = createSignal(false)
  const settled = () => props.actions.answer(props.block, props.question)
  const labels = () =>
    props.ask.options.filter((o) => settled().choice.includes(o.id)).map((o) => o.label)
  return (
    <div>
      <button
        type="button"
        aria-expanded={open()}
        onClick={() => setOpen(!open())}
        class="flex w-full min-w-0 items-center gap-2.5 py-2 text-left"
      >
        <Icon name="check" class="size-4 text-foreground" />
        <span class="min-w-0 flex-1 truncate text-small text-muted-foreground">
          {props.ask.question}
        </span>
        <span class="shrink-0 text-small font-medium text-foreground">
          {settled().skipped
            ? "Skipped"
            : labels().length > 0
              ? labels().join(", ")
              : settled().text}
        </span>
        <Show when={labels().length > 0 && settled().text}>
          <span class="min-w-0 truncate text-caption text-muted-foreground">
            · {settled().text}
          </span>
        </Show>
        <Icon name={open() ? "down" : "chev"} class="size-3.5 text-muted-foreground" />
      </button>
      <Show when={open()}>
        <div class="pt-2">
          <AskBody
            block={props.block}
            ask={props.ask}
            question={props.question}
            actions={props.actions}
          />
        </div>
      </Show>
    </div>
  )
}

// The radio for one option or the typed answer: a single ring, a dot when on. Multi is a square.
function Radio(props: { on: boolean; multi: boolean }) {
  const shape = () => (props.multi ? "rounded-sm" : "rounded-full")
  return (
    <span
      aria-hidden="true"
      class={`flex size-5 shrink-0 items-center justify-center border ${shape()} ${
        props.on ? "border-primary bg-primary" : "border-border-strong bg-card"
      }`}
    >
      <Show when={props.on}>
        <span data-fill="" class={`size-1.5 bg-primary-foreground ${shape()}`} />
      </Show>
    </span>
  )
}

// A choice's role and state. Its role depends on `multi` (a checkbox or a radio), so it is spread on.
const choiceAria = (
  on: boolean,
  multi: boolean,
): { role: "checkbox" | "radio"; "aria-checked": boolean } => ({
  role: multi ? "checkbox" : "radio",
  "aria-checked": on,
})

// The one question's body. Options are radios (checkboxes when multi) in a radiogroup labelled by
// the question, with a roving tab stop. `commit` is the card's own primary action, where Send answer sits.
// Up and Down move between the choices and the typed-answer row. They live here, with the one tab
// stop, so a standalone question has them as well as a step in an Asks group.
function moveOption(e: KeyboardEvent & { currentTarget: HTMLElement }) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
  const from = (e.target as HTMLElement).closest<HTMLElement>('[role="radio"], [role="checkbox"]')
  if (!from) return
  const list = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"], [role="checkbox"]'),
  ).filter((el) => !(el as HTMLButtonElement).disabled)
  const at = list.indexOf(from)
  const delta = e.key === "ArrowDown" ? 1 : -1
  e.preventDefault()
  e.stopPropagation()
  list[(at + delta + list.length) % list.length]?.focus()
}

function AskBody(props: {
  block: BlockView
  ask: AskSpec
  question?: string
  actions: Actions
  commit?: JSX.Element
}) {
  const view = () => props.actions.answer(props.block, props.question)
  const chosen = () => props.ask.options.filter((o) => view().choice.includes(o.id))
  const headingId = () => `ask-q-${props.block.id}-${props.question ?? "one"}`
  // The typed answer is selected when its box is open or it already holds text. Choosing an option
  // clears it, and choosing the typed answer clears the options: the two are exclusive.
  const [typing, setTyping] = createSignal(false)
  const otherOn = () => typing() || view().text !== ""
  const openOther = () => {
    setTyping(true)
    props.actions.other(props.block, props.question)
  }
  // One tab stop: the chosen option, else the first option, else the typed answer when it is on.
  const optionTab = (on: boolean, i: number) =>
    on || (view().choice.length === 0 && !otherOn() && i === 0) ? 0 : -1

  return (
    <>
      <p id={headingId()} class="mt-3 font-serif text-lede text-foreground">
        {props.ask.question}
      </p>
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: a radiogroup or group is named by its question (ARIA 1.2 allows it; the rule's table does not list it) */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the group has a role; the keys only move focus between its buttons */}
      <div
        role={props.ask.multi ? "group" : "radiogroup"}
        aria-labelledby={headingId()}
        class="mt-3.5 flex flex-col"
        onKeyDown={moveOption}
      >
        <For each={props.ask.options}>
          {(option, i) => {
            const on = () => view().choice.includes(option.id)
            return (
              <button
                type="button"
                {...choiceAria(on(), props.ask.multi)}
                tabIndex={optionTab(on(), i())}
                data-option=""
                disabled={view().locked}
                onClick={() => {
                  setTyping(false)
                  props.actions.pick(props.block, option.id, props.ask.multi, props.question)
                }}
                class={`flex w-full items-center gap-3 border-t border-border py-2.5 text-left text-strong font-medium text-foreground disabled:cursor-default ${
                  view().locked && !on() ? "text-muted-foreground" : ""
                }`}
              >
                <Radio on={on()} multi={props.ask.multi} />
                <span class="min-w-0 flex-1">{option.label}</span>
                <Show when={option.recommended}>
                  <span class="text-caption font-medium text-agent-ink">Recommended</span>
                </Show>
              </button>
            )
          }}
        </For>
        <Show
          when={otherOn()}
          fallback={
            <button
              type="button"
              {...choiceAria(false, props.ask.multi)}
              tabIndex={-1}
              data-other=""
              disabled={view().locked}
              onClick={openOther}
              class="flex items-center gap-3 border-t border-border py-2.5 text-left text-strong font-medium text-muted-foreground last:border-b disabled:cursor-default"
            >
              <Radio on={false} multi={props.ask.multi} />
              <span class="min-w-0 flex-1">Type your own answer…</span>
            </button>
          }
        >
          <div
            role="presentation"
            class="flex items-center gap-3 border-t border-border py-2.5 last:border-b"
          >
            <Radio on multi={props.ask.multi} />
            <Show
              when={props.actions.images && !view().locked}
              fallback={
                <input
                  aria-label="Your own answer"
                  placeholder="Type your own answer…"
                  disabled={view().locked}
                  value={view().text}
                  ref={(el) => queueMicrotask(() => !view().locked && el.focus())}
                  onFocus={openOther}
                  onInput={(e) =>
                    props.actions.setText(props.block, e.currentTarget.value, props.question)
                  }
                  class="min-w-0 flex-1 bg-transparent text-strong font-medium text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
                />
              }
            >
              <div class="min-w-0 flex-1">
                <Composer
                  bare
                  label="Your own answer"
                  placeholder="Type your own answer…"
                  scope={props.actions.images?.scope ?? null}
                  text={view().text}
                  onText={(text) => props.actions.setText(props.block, text, props.question)}
                  images={props.actions.images?.get(props.block, props.question) ?? []}
                  onImages={(names) =>
                    props.actions.images?.set(props.block, names, props.question)
                  }
                  fieldRef={(el) => queueMicrotask(() => el.focus())}
                />
              </div>
            </Show>
          </div>
        </Show>
      </div>
      {/* The primary commit sits bottom right, flush with the option rules (C6). */}
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 flex-wrap items-center gap-3">
          <Show when={view().locked && chosen().length > 0}>
            <p class="flex items-center gap-2 text-small text-muted-foreground">
              <Icon name="check" /> You chose{" "}
              <b class="font-semibold text-foreground">
                {chosen()
                  .map((o) => o.label)
                  .join(", ")}
              </b>
            </p>
          </Show>
          <Show when={view().locked && chosen().length === 0 && view().text !== ""}>
            <p class="flex items-center gap-2 text-small text-muted-foreground">
              <Icon name="check" /> You wrote{" "}
              <b class="font-semibold text-foreground">{view().text}</b>
            </p>
          </Show>
          <Show when={view().locked && view().skipped}>
            <p class="flex items-center gap-2 text-small text-muted-foreground">
              <Icon name="check" /> Skipped
            </p>
          </Show>
          <Show when={view().draft && !view().locked}>
            <span class="inline-flex h-6 items-center rounded-pill border border-dashed border-border-strong bg-muted px-2.5 text-caption text-muted-foreground">
              {view().skipped ? "Skipped" : "Draft"} · sends with your Send
            </span>
          </Show>
          <Show when={!view().locked && props.actions.skip}>
            <button
              type="button"
              data-skip=""
              onClick={() => {
                setTyping(false)
                props.actions.skip?.(props.block, props.question)
              }}
              class="min-h-11 text-small text-muted-foreground underline underline-offset-4 sm:min-h-8"
            >
              {view().skipped ? "Undo skip" : "Skip"}
            </button>
          </Show>
        </div>
        <Show when={props.actions.submitAnswer && !view().locked}>
          <Button
            disabled={view().choice.length === 0 && view().text.trim() === ""}
            onClick={() => props.actions.submitAnswer?.(props.block, props.question)}
          >
            Send answer
          </Button>
        </Show>
        {props.commit}
      </div>
    </>
  )
}
