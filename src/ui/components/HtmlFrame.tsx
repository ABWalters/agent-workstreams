// A sandboxed HTML page (the <Html> block). The frame has `allow-scripts` and never
// `allow-same-origin`, so the page runs in an opaque origin and cannot reach the hub. Its height is
// the block's height=, then the page's own report (postMessage) once it has loaded.
import { htmlHeights } from "@threadwrangler/core"
import { createSignal, onCleanup, onMount, Show } from "solid-js"

const MIN_HEIGHT = 40
const MAX_HEIGHT = 2000

export function HtmlFrame(props: { src?: string; height?: string; alt?: string }) {
  const [height, setHeight] = createSignal(htmlHeights.get(props.src ?? "", props.height))
  const [loaded, setLoaded] = createSignal(false)
  let frame: HTMLIFrameElement | undefined

  onMount(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frame || event.source !== frame.contentWindow) return
      const reported = (event.data as { threadwranglerHeight?: unknown } | null)
        ?.threadwranglerHeight
      if (typeof reported !== "number" || !Number.isFinite(reported)) return
      const next = Math.min(Math.max(Math.ceil(reported), MIN_HEIGHT), MAX_HEIGHT)
      htmlHeights.set(props.src ?? "", next)
      setHeight(next)
    }
    window.addEventListener("message", onMessage)
    onCleanup(() => window.removeEventListener("message", onMessage))
  })

  return (
    <figure class="my-3">
      <Show
        when={props.src}
        fallback={
          <p class="text-small text-muted-foreground">
            Live preview: {props.alt ?? "open the page to see it"}
          </p>
        }
      >
        <iframe
          ref={frame}
          src={props.src}
          sandbox="allow-scripts"
          title={props.alt ?? "Live preview"}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          class="w-full rounded-md border border-border"
          classList={{ "bg-muted": !loaded(), "bg-card": loaded() }}
          style={{ height: `${height()}px` }}
        />
      </Show>
    </figure>
  )
}
