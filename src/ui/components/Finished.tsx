// The close-out card: a done-tone block with a serif "Finished." instead of a bare badge. Its check
// draws in once (see `.check-draw` in theme.css); reduced motion shows it at once.
import { Check } from "lucide-solid"
import { Show } from "solid-js"

export function Finished(props: { summary?: string; at?: string }) {
  return (
    <section class="rounded-lg border border-border bg-card p-5">
      <div class="flex items-center gap-3">
        <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-card">
          <Check
            class="check-draw size-4.5 text-tone-done-bar"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </span>
        <h3 class="font-serif text-heading font-medium text-foreground">Finished.</h3>
      </div>
      <Show when={props.summary}>
        <p class="mt-2 text-small text-muted-foreground">{props.summary}</p>
      </Show>
    </section>
  )
}
