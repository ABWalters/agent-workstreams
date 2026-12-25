// An Image is a picture the hub stored (a file= or asset= name) or an inline SVG. An SVG is shown as
// an <img> data URL, so it is never parsed into the page and cannot run script. The hub has already
// made the SVG canonical (mdx/svg.ts).
import { svgSize } from "@threadwrangler/core"
import { svgDataUrl } from "../../shared/links.ts"
import { usePictureSize } from "./picture-sizes.ts"
import { Zoomable } from "./Zoomable.tsx"

export function Image(props: { src?: string; name?: string; svg?: string; alt?: string }) {
  const sizeOf = usePictureSize()
  if (props.svg) {
    return (
      <figure class="my-3 overflow-auto rounded-md border border-border bg-card p-3">
        <Zoomable
          src={svgDataUrl(props.svg)}
          alt={props.alt}
          size={svgSize(props.svg) ?? undefined}
        />
      </figure>
    )
  }
  return (
    <figure class="my-3">
      {props.src ? (
        <Zoomable
          class="rounded-md border border-border"
          src={props.src}
          alt={props.alt}
          size={sizeOf(props.name)}
        />
      ) : (
        <p class="text-small text-muted-foreground">
          Image: {props.alt ?? "open the page to see it"}
        </p>
      )}
    </figure>
  )
}

// The address of a stored picture, or undefined when the block names none (an SVG).
export function imageSrc(name: string | undefined, assetUrl: (name: string) => string) {
  return name ? assetUrl(name) : undefined
}
