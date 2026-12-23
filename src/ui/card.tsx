// One chat card: a block (Ask or ActionRequired), a progress note, or the Finished card. It draws
// the structured content the tool returned and answers through respond_from_card.

import {
  type BlockView,
  displayStatus,
  fingerprintOf,
  type Turn,
  type Workstream,
} from "@status-hub/contract"
import { createSignal, Match, Show, Switch } from "solid-js"
import { render } from "solid-js/web"
import { type Actions, settledAnswer } from "./actions.ts"
import type { Reply } from "./api.ts"
import { respondArguments } from "./card-args.ts"
import { connectHost, type HostMessage } from "./card-host.ts"
import { type CardState, cardStateFor, replyFailure, type ToolResult } from "./card-view.ts"
import { Finished } from "./components/Finished.tsx"
import { Notification } from "./components/Notification.tsx"
import { Card, Status } from "./components/ui.tsx"
import { Blocks } from "./render/Tree.tsx"
import "./theme.css"

const noAsset = () => ""

function App() {
  const [state, setState] = createSignal<CardState>({ view: "waiting" })
  const host = connectHost((event) => setState(cardStateFor(event)))
  window.addEventListener("message", (event: MessageEvent<HostMessage>) => host.receive(event.data))

  const reply =
    (workstream: string) =>
    async (body: Reply): Promise<void> => {
      if (body.kind === "comment") throw new Error("comments are added in the viewer")
      // A tool failure comes back as an error result: its message is thrown, so the card shows it.
      const result = (await host.call("tools/call", {
        name: "respond_from_card",
        arguments: respondArguments(workstream, body),
      })) as ToolResult
      const failure = replyFailure(result)
      if (failure) throw new Error(failure)
    }

  // Every result ends in a drawn state: a card, a line of text, an error or a cancellation.
  return (
    <div class="p-3">
      <Switch fallback={<p class="text-sm text-muted-foreground">Waiting for the card…</p>}>
        <Match when={state().view === "block" && state()}>
          {(s) => {
            const card = s() as Extract<CardState, { view: "block" }>
            return (
              <BlockCard
                ws={card.data.workstream}
                block={card.data.block}
                turn={card.data.turn}
                reply={reply}
              />
            )
          }}
        </Match>
        <Match when={state().view === "notify" && state()}>
          {(s) => {
            const note = s() as Extract<CardState, { view: "notify" }>
            return (
              <Notification at={note.data.notification.at.slice(11, 16)}>
                {note.data.notification.text}
              </Notification>
            )
          }}
        </Match>
        <Match when={state().view === "finished" && state()}>
          {(s) => (
            <Finished
              summary={(s() as Extract<CardState, { view: "finished" }>).data.workstream.summary}
            />
          )}
        </Match>
        <Match when={state().view === "text" && state()}>
          {(s) => <p class="text-sm text-foreground">{(s() as { text: string }).text}</p>}
        </Match>
        <Match when={state().view === "error" && state()}>
          {(s) => (
            <p role="alert" class="text-sm text-destructive">
              {(s() as { message: string }).message}
            </p>
          )}
        </Match>
        <Match when={state().view === "cancelled" && state()}>
          {(s) => <p class="text-sm text-muted-foreground">{(s() as { reason: string }).reason}</p>}
        </Match>
      </Switch>
    </div>
  )
}

// A card has no composer, so its Ask and tick send at once. A group sends each question on its own.
// The state lives here, keyed by question ("" for a single Ask).
function BlockCard(props: {
  ws: Workstream
  block: BlockView
  turn: Turn
  reply: (workstream: string) => (body: Reply) => Promise<void>
}) {
  const key = (question?: string) => question ?? ""
  const [choices, setChoices] = createSignal<Record<string, string[]>>(
    Object.fromEntries([
      ["", props.block.chosen],
      ...(props.block.questions ?? []).map((q) => [q.id, q.chosen]),
    ]),
  )
  const [texts, setTexts] = createSignal<Record<string, string>>({})
  const [sent, setSent] = createSignal<Record<string, boolean>>({})
  const [skipped, setSkipped] = createSignal<Record<string, boolean>>({})
  const send = props.reply(props.ws.id)
  // The last answer that failed, shown on the card until the next one is sent.
  const [failure, setFailure] = createSignal<string | null>(null)
  const attempt = async (body: Reply, after: () => void) => {
    setFailure(null)
    try {
      await send(body)
      after()
    } catch (error) {
      setFailure((error as Error).message || "The answer was not recorded.")
    }
  }
  const locked = (question?: string) =>
    sent()[key(question)] === true || settledAnswer(props.block, question) !== null
  const actions: Actions = {
    answer: (_block, question) => ({
      choice: settledAnswer(props.block, question)?.chosen ?? choices()[key(question)] ?? [],
      text: texts()[key(question)] ?? "",
      skipped: settledAnswer(props.block, question)?.skipped ?? skipped()[key(question)],
      locked: locked(question),
      draft: false,
    }),
    pick: (_block, option, multi, question) => {
      setChoices((cur) => ({
        ...cur,
        [key(question)]: pickedChoice(cur[key(question)] ?? [], option, multi),
      }))
      setTexts((cur) => ({ ...cur, [key(question)]: "" }))
    },
    other: (_block, question) => setChoices((cur) => ({ ...cur, [key(question)]: [] })),
    setText: (_block, value, question) => setTexts((cur) => ({ ...cur, [key(question)]: value })),
    submitAnswer: async (_block, question) => {
      await attempt(
        {
          block: props.block.id,
          kind: "answer",
          question,
          choice: choices()[key(question)] ?? [],
          text: texts()[key(question)] ?? "",
          // The version on this card: a changed Ask is refused, not answered with new wording.
          fingerprint: fingerprintOf(props.block, question),
        },
        () => setSent((cur) => ({ ...cur, [key(question)]: true })),
      )
    },
    skip: async (_block, question) => {
      await attempt(
        {
          block: props.block.id,
          kind: "answer",
          question,
          skipped: true,
          fingerprint: fingerprintOf(props.block, question),
        },
        () => {
          setChoices((cur) => ({ ...cur, [key(question)]: [] }))
          setTexts((cur) => ({ ...cur, [key(question)]: "" }))
          setSkipped((cur) => ({ ...cur, [key(question)]: true }))
          setSent((cur) => ({ ...cur, [key(question)]: true }))
        },
      )
    },
    done: () => ({ on: locked(), locked: locked(), draft: false }),
    toggleDone: async () => {
      await attempt(
        {
          block: props.block.id,
          kind: "done",
          fingerprint: fingerprintOf(props.block),
        },
        () => setSent((cur) => ({ ...cur, "": true })),
      )
    },
  }
  return (
    <Card class="p-4">
      <div class="mb-2 flex items-center justify-between gap-3">
        <span class="text-small text-muted-foreground">{props.ws.title}</span>
        <Status display={displayStatus(props.ws.state, props.turn)} />
      </div>
      <Show when={failure()}>
        {(message) => (
          <p role="alert" class="mb-2 text-sm text-destructive">
            {message()}
          </p>
        )}
      </Show>
      <Blocks
        node={props.block.tree}
        ctx={{
          workstream: props.ws.id,
          block: props.block,
          actions,
          assetUrl: noAsset,
        }}
      />
    </Card>
  )
}

function pickedChoice(current: string[], option: string, multi: boolean): string[] {
  if (!multi) return [option]
  return current.includes(option) ? current.filter((c) => c !== option) : [...current, option]
}

const root = document.getElementById("app")
if (root) render(() => <App />, root)
