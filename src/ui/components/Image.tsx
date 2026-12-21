// An Image is a picture the hub stored (a file= or asset= name) or an inline SVG. An SVG is shown as
// an <img> data URL, so it is never parsed into the page and cannot run script. The hub has already
// made the SVG canonical (mdx/svg.ts). A card has no asset URL, so it shows the alt text.
import { svgDataUrl } from "../../shared/links.ts"

export function Image(props: { src?: string; svg?: string; alt?: string }) {
  if (props.svg) {
    return (
      <figure class="my-3 overflow-auto rounded-md border border-border bg-card p-3">
        <img class="max-w-full" src={svgDataUrl(props.svg)} alt={props.alt ?? ""} />
      </figure>
    )
  }
  return (
    <figure class="my-3">
      {props.src ? (
        <img
          class="max-w-full rounded-md border border-border"
          src={props.src}
          alt={props.alt ?? ""}
        />
      ) : (
        <p class="text-small text-muted-foreground">
          Image: {props.alt ?? "open the page to see it"}
        </p>
      )}
    </figure>
  )
}

// The address of a stored picture, or undefined when the block names none (a card, or an SVG).
export function imageSrc(name: string | undefined, assetUrl: (name: string) => string) {
  return name ? assetUrl(name) : undefined
}
