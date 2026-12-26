import { For, Show } from "solid-js"
import { assetUrl, type createAttachments } from "../attachments.ts"
import { Icon } from "./ui.tsx"

// The attached pictures: uploaded ones, then the ones still uploading or waiting to be tried again.
export function Thumbs(props: {
  scope: string | null
  images: string[]
  attachments: ReturnType<typeof createAttachments>
  onRemove: (name: string) => void
}) {
  const nothing = () => props.images.length === 0 && props.attachments.pending().length === 0
  return (
    <Show when={!nothing()}>
      <ul class="mx-1.5 mt-2 flex flex-wrap gap-3" aria-label="Attached images">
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
