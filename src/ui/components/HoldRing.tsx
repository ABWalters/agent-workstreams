// The undo hold's countdown: a ring that empties over the hold, with the seconds left inside.
// Reduced motion hides the ring (`.hold-ring` in theme.css), so only the number is left.
export function HoldRing(props: { seconds: number; progress: number }) {
  const radius = 14
  const length = 2 * Math.PI * radius
  return (
    <span class="relative flex size-9 shrink-0 items-center justify-center">
      <svg
        class="hold-ring absolute inset-0 size-9 -rotate-90 text-agent"
        viewBox="0 0 36 36"
        aria-hidden="true"
      >
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke="currentColor"
          stroke-opacity="0.2"
          stroke-width="2"
        />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-dasharray={String(length)}
          stroke-dashoffset={String(length * (1 - Math.min(1, Math.max(0, props.progress))))}
        />
      </svg>
      <span class="text-small font-semibold tabular-nums text-foreground">{props.seconds}</span>
    </span>
  )
}
