// The one text composer: a card with a message box, the pictures attached to it, a mic and an attach
// button, and the primary action. Home's "start a thread", the thread's reply bar, the comment
// sheet and a typed answer all use it; each passes what differs: the recipient row (`header`), the
// placeholder and the primary action. Nothing here knows what the text is for.

import { MAX_IMAGES } from "@threadwrangler/contract"
import { composerExpanded } from "@threadwrangler/core"
import { createEffect, createSignal, For, type JSX, onCleanup, onMount, Show } from "solid-js"
import { type AttachEnv, assetUrl, createAttachments, holdSends } from "../attachments.ts"
import { dictateInto, type Field } from "../dictated.ts"
import { DictationPanel, MicButton, RecordingBar } from "./Dictation.tsx"
import { Icon, type IconName } from "./ui.tsx"

export type Primary = {
  label: string
  icon?: IconName
  tone?: "agent" | "ink"
  disabled?: boolean
  onClick: () => void
}

const TONE = { agent: "bg-agent text-agent-foreground", ink: "bg-primary text-primary-foreground" }
const TOOL =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full cursor-pointer text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-45"
export const ACTION =
  "inline-flex h-11 min-w-0 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-pill px-4 text-ui font-semibold no-underline transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-45"

export function Composer(props: {
  // The accessible name of the message box.
  label: string
  placeholder: string
  text: string
  onText: (text: string) => void
  // The uploaded pictures, by asset name, and the thread they belong to (null for a request).
  images: string[]
  onImages: (names: string[]) => void
  scope: string | null
  // A row above the message: the recipient on Home, the pending-comments chip on a page.
  header?: JSX.Element
  // A line under the message: an error, or a note.
  notice?: JSX.Element
  rows?: number
  primary?: Primary
  // Sits before the primary action.
  secondary?: JSX.Element
  // Replaces the primary action. `blocked` is true while a picture is uploading or failed.
  actions?: (ctx: { blocked: () => boolean }) => JSX.Element
  // Enter sends (a desktop reply bar); Ctrl or Cmd+Enter always does.
  onSubmit?: () => void
  enterSends?: boolean
  // This composer's normal send, for "stop and send" while recording. Without it there is only stop.
  onVoiceSend?: () => void
  fieldRef?: (el: Field) => void
  autofocus?: boolean
  // Inside a sheet that is already a card: no border or shadow of its own.
  bare?: boolean
  // The reply bar: at rest only the field and the action show; the plus and mic come in on focus.
  collapsible?: boolean
  // Test seam: how pictures are shrunk and uploaded.
  attachEnv?: Partial<AttachEnv>
}) {
  let field: Field | undefined
  let picker: HTMLInputElement | undefined
  let camera: HTMLInputElement | undefined
  const [menu, setMenu] = createSignal(false)
  const [focused, setFocused] = createSignal(false)
  let shell: HTMLElement | undefined
  const into = dictateInto({
    el: () => field,
    get: () => props.text,
    set: (value) => props.onText(value),
    send: () => {
      if (!files.blocked()) props.onVoiceSend?.()
    },
  })
  const recording = () => into.dictation.phase() === "recording"
  const expanded = () =>
    !props.collapsible ||
    composerExpanded({
      focused: focused(),
      drafted: props.text !== "" || props.images.length > 0 || files.pending().length > 0,
      voice: into.dictation.phase() !== "idle",
      problem: !!files.error(),
    })
  // Nothing else sends while a recording is on its way to being sent.
  const held = () => files.blocked() || into.dictation.sendNext()
  const files = createAttachments({
    get scope() {
      return props.scope
    },
    images: () => props.images,
    setImages: (names) => props.onImages(names),
    get env() {
      return props.attachEnv
    },
  })
  holdSends(() => props.scope, files.blocked)
  const full = () => props.images.length + files.pending().length >= MAX_IMAGES
  const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches
  const chosen = (input: HTMLInputElement | undefined) => {
    if (!input?.files) return
    void files.add(Array.from(input.files))
    input.value = ""
    setMenu(false)
  }
  // The message box grows with its text, up to about six lines.
  const grow = () => {
    if (!field) return
    field.style.height = "auto"
    field.style.height = `${Math.min(field.scrollHeight, 168)}px`
  }
  createEffect(() => {
    props.text
    queueMicrotask(grow)
  })
  onMount(() => {
    if (props.autofocus) field?.focus()
    const close = (e: PointerEvent) => {
      if (menu() && !(e.target as Element).closest("[data-attach]")) setMenu(false)
    }
    document.addEventListener("pointerdown", close)
    onCleanup(() => document.removeEventListener("pointerdown", close))
  })
  const attach = () => {
    if (coarse()) setMenu(!menu())
    else picker?.click()
  }
  return (
    <div class="relative" data-composer>
      <div class={props.bare ? "mt-2" : "absolute inset-x-0 bottom-full"}>
        <DictationPanel into={into} />
      </div>
      <section
        ref={shell}
        aria-label={props.label}
        class={props.bare ? "" : "rounded-lg border border-border bg-card p-3 shadow-float"}
      >
        {props.header}
        <textarea
          ref={(el) => {
            field = el
            props.fieldRef?.(el)
          }}
          aria-label={props.label}
          placeholder={props.placeholder}
          rows={props.rows ?? 1}
          enterkeyhint={props.enterSends ? "send" : "enter"}
          class="block max-h-42 w-full resize-none bg-transparent py-1.5 text-body text-foreground outline-none placeholder:text-muted-foreground"
          classList={{ "mt-2": props.header !== undefined }}
          value={props.text}
          onFocus={() => setFocused(true)}
          onBlur={(e) => setFocused(shell?.contains(e.relatedTarget as Node | null) ?? false)}
          onInput={(e) => {
            props.onText(e.currentTarget.value)
            into.settle()
            grow()
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.isComposing || !props.onSubmit) return
            if (held() || recording()) return
            const plain = props.enterSends && !e.shiftKey && !coarse()
            if (plain || e.metaKey || e.ctrlKey) {
              e.preventDefault()
              props.onSubmit()
            }
          }}
          onPaste={(e) => {
            const pictures = Array.from(e.clipboardData?.files ?? []).filter((f) =>
              f.type.startsWith("image/"),
            )
            if (pictures.length === 0) return
            e.preventDefault()
            void files.add(pictures)
          }}
        />
        <Thumbs
          scope={props.scope}
          images={props.images}
          attachments={files}
          onRemove={files.remove}
        />
        <Show when={files.error()}>
          <p role="alert" class="mt-2 text-small text-destructive">
            {files.error()}
          </p>
        </Show>
        {props.notice}
        <Show when={recording()}>
          <RecordingBar into={into} canSend={props.onVoiceSend !== undefined} />
        </Show>
        {/* Hidden, not removed: the pickers and the mic's shortcut stay alive. */}
        {/* A tap on a tool keeps the focus in the field, so the tools stay while it is tapped. */}
        <div
          role="toolbar"
          aria-label="Tools"
          class="mt-1 flex items-center gap-1"
          classList={{ hidden: recording() }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div class="relative" data-attach classList={{ hidden: !expanded() }}>
            <button
              type="button"
              class={TOOL}
              aria-label={
                full() ? `Attach an image (${MAX_IMAGES} is the most)` : "Attach an image"
              }
              aria-haspopup={coarse() ? "menu" : undefined}
              aria-expanded={coarse() ? menu() : undefined}
              disabled={full()}
              onClick={attach}
            >
              <Icon name="image" class="size-5" />
            </button>
            <Show when={menu()}>
              <div
                role="menu"
                class="absolute bottom-full left-0 z-10 mb-2 w-48 rounded-md border border-border bg-card p-1 shadow-float"
              >
                <button
                  type="button"
                  role="menuitem"
                  class="flex min-h-11 w-full items-center gap-3 rounded-sm px-3 text-ui text-foreground hover:bg-muted"
                  onClick={() => picker?.click()}
                >
                  <Icon name="image" /> Photo library
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="flex min-h-11 w-full items-center gap-3 rounded-sm px-3 text-ui text-foreground hover:bg-muted"
                  onClick={() => camera?.click()}
                >
                  <Icon name="camera" /> Take a photo
                </button>
              </div>
            </Show>
            <input
              ref={picker}
              type="file"
              accept="image/*"
              multiple
              hidden
              aria-hidden="true"
              tabIndex={-1}
              data-picker="library"
              onChange={() => chosen(picker)}
            />
            <input
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              aria-hidden="true"
              tabIndex={-1}
              data-picker="camera"
              onChange={() => chosen(camera)}
            />
          </div>
          {/* Hidden, not removed: the mic's keyboard shortcut lives in it. */}
          <div classList={{ hidden: !expanded() }}>
            <MicButton into={into} />
          </div>
          <span class="min-w-0 flex-1" />
          {props.secondary}
          <Show
            when={props.actions}
            fallback={<Primary primary={props.primary} blocked={held} uploading={files.blocked} />}
          >
            {(actions) => actions()({ blocked: held })}
          </Show>
        </div>
      </section>
    </div>
  )
}

function Primary(props: { primary?: Primary; blocked: () => boolean; uploading: () => boolean }) {
  return (
    <Show when={props.primary}>
      {(p) => (
        <button
          type="button"
          class={`${ACTION} ${TONE[p().tone ?? "agent"]}`}
          disabled={p().disabled || props.blocked()}
          title={props.uploading() ? "Wait for the pictures to finish uploading" : undefined}
          onClick={p().onClick}
        >
          {p().label}
          <Show when={p().icon}>{(icon) => <Icon name={icon()} class="size-3.5" />}</Show>
        </button>
      )}
    </Show>
  )
}

// The attached pictures: uploaded ones, then the ones still uploading or waiting to be tried again.
function Thumbs(props: {
  scope: string | null
  images: string[]
  attachments: ReturnType<typeof createAttachments>
  onRemove: (name: string) => void
}) {
  const nothing = () => props.images.length === 0 && props.attachments.pending().length === 0
  return (
    <Show when={!nothing()}>
      <ul class="mt-2 flex flex-wrap gap-3" aria-label="Attached images">
        <For each={props.images}>
          {(name, i) => (
            <li class="relative size-16 shrink-0">
              <img
                src={assetUrl(props.scope, name)}
                alt={`Attachment ${i() + 1}`}
                class="size-16 rounded-md border border-border object-cover"
              />
              <Remove label={`Remove image ${i() + 1}`} onClick={() => props.onRemove(name)} />
            </li>
          )}
        </For>
        <For each={props.attachments.pending()}>
          {(item) => (
            <li class="relative size-16 shrink-0" data-state={item.state}>
              <img
                src={item.url}
                alt=""
                class={`size-16 rounded-md border border-border object-cover ${item.state === "uploading" ? "opacity-50" : ""}`}
              />
              <Show
                when={item.state === "failed"}
                fallback={
                  <span
                    class="absolute inset-0 flex items-center justify-center text-caption text-foreground"
                    role="status"
                  >
                    Uploading…
                  </span>
                }
              >
                <button
                  type="button"
                  style={{ position: "absolute", inset: 0 }}
                  class="flex flex-col items-center justify-center rounded-md bg-card/80 text-caption font-semibold text-destructive"
                  aria-label={`Upload failed: ${item.message} Try again`}
                  onClick={() => props.attachments.retry(item.key)}
                >
                  Retry
                </button>
              </Show>
              <Remove label="Remove this image" onClick={() => props.attachments.drop(item.key)} />
            </li>
          )}
        </For>
      </ul>
      <Show when={props.attachments.pending().some((p) => p.state === "failed")}>
        <p role="alert" class="mt-2 text-small text-destructive">
          {props.attachments.pending().find((p) => p.state === "failed")?.message} Retry the picture
          or remove it to send.
        </p>
      </Show>
    </Show>
  )
}

// A 44 px target on the corner of a thumbnail, drawn as a small round button.
function Remove(props: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      // Inline: the coarse-pointer rule in theme.css sets every button `position: relative`.
      style={{ position: "absolute", top: "-0.75rem", right: "-0.75rem" }}
      class="flex size-11 items-center justify-center"
      onClick={props.onClick}
    >
      <span class="flex size-6 items-center justify-center rounded-full border border-border-strong bg-card text-foreground shadow-card">
        <Icon name="x" class="size-3.5" />
      </span>
    </button>
  )
}
