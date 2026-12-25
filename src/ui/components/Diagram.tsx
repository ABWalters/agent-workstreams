// A Mermaid diagram from a fenced block, already rendered by the server (mdx/mermaid.ts). The SVG
// is inserted only if it passes the same check as on the server; otherwise, or when there is no
// SVG, the diagram's source is shown so the reader still has the content.

import { unsafeSvg } from "@threadwrangler/pages/diagram"
import { Show } from "solid-js"
import "./Diagram.css"

export function Diagram(props: { svg?: string; source: string }) {
  const safe = () => (props.svg && !unsafeSvg(props.svg) ? props.svg : undefined)
  return (
    <Show
      when={safe()}
      fallback={
        <figure class="my-3">
          <pre class="overflow-x-auto rounded-md bg-muted p-3 font-mono text-caption text-foreground">
            <code>{props.source}</code>
          </pre>
          <figcaption class="mt-1 text-small text-muted-foreground">
            Diagram couldn't render. The source is shown instead.
          </figcaption>
        </figure>
      }
    >
      <figure
        class="diagram my-3 overflow-x-auto rounded-md border border-border bg-card p-3"
        innerHTML={safe()}
      />
    </Show>
  )
}
