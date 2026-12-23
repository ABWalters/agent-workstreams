// The snackbar's ring: empties once over the time left. Reduced motion shows the seconds instead
// (theme.css).
import { createMemo, Show } from "solid-js"
import { Icon } from "./ui.tsx"

const RADIUS = 12
const LENGTH = 2 * Math.PI * RADIUS

export function Ring(props: { key: string; left: number; ms: number; bad?: boolean }) {
  // Read once for each run, so the animation is not restarted as the time passes.
  const run = createMemo(() => {
    void props.key
    return { ms: Math.max(props.ms, 1), gone: Math.max(0, props.ms - props.left) }
  })
  return (
    <span class="relative grid size-7 shrink-0 place-items-center" aria-hidden="true">
      <Show when={!props.bad} fallback={<Icon name="alert" class="size-5" />}>
        <Show when={run()} keyed>
          {(r) => (
            <svg
              class="snack-arc absolute inset-0 size-7 -rotate-90"
              viewBox="0 0 28 28"
              aria-hidden="true"
            >
              <circle
                cx="14"
                cy="14"
                r={RADIUS}
                class="fill-none stroke-2 stroke-current opacity-25"
              />
              <circle
                cx="14"
                cy="14"
                r={RADIUS}
                class="snack-run fill-none stroke-2 stroke-current"
                stroke-linecap="round"
                stroke-dasharray={String(LENGTH)}
                style={{
                  "--len": String(LENGTH),
                  "animation-duration": `${r.ms}ms`,
                  "animation-delay": `-${r.gone}ms`,
                }}
              />
            </svg>
          )}
        </Show>
        <Icon name="check" class="snack-tick size-3.5" />
        <b class="snack-secs tabular-nums">{Math.ceil(props.left / 1000)}</b>
      </Show>
    </span>
  )
}
