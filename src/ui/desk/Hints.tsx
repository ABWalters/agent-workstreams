import { For } from "solid-js"

export function Hints(props: { keys: [string, string][] }) {
  return (
    <div class="desk-keys">
      <For each={props.keys}>
        {([key, does]) => (
          <span class="whitespace-nowrap">
            <kbd>{key}</kbd>
            {does}
          </span>
        )}
      </For>
    </div>
  )
}
