// The pieces of a Message card: the recipient and subject lines, the text with its changes
// marked, and the in-place editor.
import type { MessageContent } from "@threadwrangler/contract"
import { wordDiff } from "@threadwrangler/core"
import { recipient } from "@threadwrangler/pages/message-text"
import { For, Show } from "solid-js"

export function Changes(props: { before: string; after: string }) {
  return (
    <For each={wordDiff(props.before, props.after)}>
      {(part) =>
        part.kind === "add" ? (
          <ins>{part.text}</ins>
        ) : part.kind === "del" ? (
          <del>{part.text}</del>
        ) : (
          part.text
        )
      }
    </For>
  )
}

// `old` is the text the shown one is compared with.
export function Words(props: {
  content: MessageContent
  old?: MessageContent
  chat?: string
  clipped?: boolean
}) {
  const who = () => recipient(props.content.to)
  const moved = () => (props.old && props.old.to !== props.content.to ? props.old : undefined)
  return (
    <>
      <div class="msg-line msg-first">
        <span>To</span>
        <div>
          <Show
            when={!moved()}
            fallback={<Changes before={moved()?.to ?? ""} after={props.content.to} />}
          >
            <strong class="font-semibold">{who().name || who().address}</strong>{" "}
            <Show when={props.chat || who().name}>
              <span class="msg-address">{props.chat ? `on ${props.chat}` : who().address}</span>
            </Show>
          </Show>
        </div>
      </div>
      <Show when={!props.chat}>
        <div class="msg-line">
          <span>Subject</span>
          <div class="font-serif text-lede font-medium">
            <Changes
              before={props.old?.subject ?? props.content.subject ?? ""}
              after={props.content.subject ?? ""}
            />
          </div>
        </div>
      </Show>
      <div
        class={props.chat ? "msg-bubble" : "msg-body"}
        data-clipped={props.clipped ? "" : undefined}
      >
        <Changes before={props.old?.body ?? props.content.body} after={props.content.body} />
      </div>
    </>
  )
}

export function Editor(props: {
  content: MessageContent
  chat: boolean
  onChange: (content: MessageContent) => void
}) {
  // The address alone is edited; a name in to= stays with it.
  const who = () => recipient(props.content.to)
  const withAddress = (address: string) => (who().name ? `${who().name} <${address}>` : address)
  const set = (patch: Partial<MessageContent>) => props.onChange({ ...props.content, ...patch })
  return (
    <div class="mt-3 flex flex-col gap-3">
      <Show when={!props.chat}>
        <label class="msg-field">
          <span>To</span>
          <input
            type="email"
            value={who().address}
            onInput={(e) => set({ to: withAddress(e.currentTarget.value) })}
          />
        </label>
        <label class="msg-field">
          <span>Subject</span>
          <input
            type="text"
            value={props.content.subject ?? ""}
            onInput={(e) => set({ subject: e.currentTarget.value })}
          />
        </label>
      </Show>
      <textarea
        class="msg-text"
        aria-label="Message text"
        rows={8}
        value={props.content.body}
        onInput={(e) => set({ body: e.currentTarget.value })}
      />
    </div>
  )
}
