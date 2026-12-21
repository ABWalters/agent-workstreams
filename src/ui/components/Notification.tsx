import type { ParentProps } from "solid-js"

export function Notification(props: ParentProps<{ at?: string }>) {
  return (
    <div class="flex gap-3 border-l-2 border-border py-1 pl-3 text-body text-foreground">
      <div class="min-w-0 flex-1">{props.children}</div>
      {props.at && <time class="shrink-0 text-small text-muted-foreground">{props.at}</time>}
    </div>
  )
}
