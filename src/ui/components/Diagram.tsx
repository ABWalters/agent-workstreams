// A Mermaid diagram from a fenced block, already rendered by the server (mdx/mermaid.ts). The SVG
// is inserted only if it passes the same check as on the server; otherwise, or when there is no
// SVG, the diagram's source is shown so the reader still has the content.

import { svgSize } from "@threadwrangler/core"
import { unsafeSvg } from "@threadwrangler/pages/diagram"
import { Show } from "solid-js"
import "./Diagram.css"

// A fitted drawing no wider than this scales down the last few pixels; a wider one scrolls.
const SHRINKS = 400

export function Diagram(props: { svg?: string; narrow?: string; source: string }) {
  const checked = (svg?: string) => (svg && !unsafeSvg(svg) ? svg : undefined)
  const safe = () => checked(props.svg)
  const narrow = () => checked(props.narrow)
  const shrinks = () => (svgSize(narrow() ?? "")?.width ?? 0) <= SHRINKS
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
      <div class="diagram-box my-3">
        <figure
          class="diagram overflow-x-auto rounded-md border border-border bg-card p-3"
          data-fits={narrow() ? "" : undefined}
          data-shrinks={narrow() && shrinks() ? "" : undefined}
        >
          <div class="diagram-wide" innerHTML={safe()} />
          <Show when={narrow()}>{(svg) => <div class="diagram-narrow" innerHTML={svg()} />}</Show>
        </figure>
      </div>
    </Show>
  )
}
