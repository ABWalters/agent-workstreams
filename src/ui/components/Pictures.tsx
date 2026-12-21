// The pictures that came with a message the user sent: small thumbnails that open the full picture.
// `scope` is the workstream they were uploaded to, or null for a request that has none yet.
import { For, Show } from "solid-js"
import { assetUrl } from "../attachments.ts"

export function Pictures(props: { scope: string | null; names?: string[] }) {
  return (
    <Show when={props.names?.length}>
      <ul class="mt-2 flex flex-wrap gap-2" aria-label="Attached images">
        <For each={props.names}>
          {(name, i) => (
            <li>
              <a
                href={assetUrl(props.scope, name)}
                target="_blank"
                rel="noreferrer"
                class="block size-14 overflow-hidden rounded-md border border-border"
              >
                <img
                  src={assetUrl(props.scope, name)}
                  alt={`Attachment ${i() + 1}`}
                  loading="lazy"
                  class="size-full object-cover"
                />
              </a>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}
