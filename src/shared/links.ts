// What a block may link to, and how an SVG is shown. Both run in the viewer, so they are pure.

const KEPT_SCHEMES = new Set(["http:", "https:", "mailto:"])

// The link target to render, or undefined when it must not be a link. Web, mail, in-page and
// same-site paths are kept. javascript:, data:, vbscript: and anything else are dropped, so the
// text still shows but cannot run. The URL parser strips tabs and newlines first, so "java\tscript:"
// is caught too.
export function safeHref(raw: string | null | undefined): string | undefined {
  const value = raw?.trim()
  if (!value) return undefined
  try {
    // Judge the scheme the parser sees, not the text: a relative value resolves against this
    // placeholder and takes its https scheme, so it is kept too.
    const url = new URL(value, "https://hub.invalid/")
    return KEPT_SCHEMES.has(url.protocol) ? value : undefined
  } catch {
    return undefined
  }
}

// How a safe link opens. In-page anchors and in-app paths stay in the tab, as do mail links; every
// other address opens in a new tab. Inside a frame (a chat card) only an anchor stays.
export type LinkKind = "anchor" | "app" | "mail" | "external"

export function linkKind(href: string, origin: string, framed = false): LinkKind {
  const value = href.trim()
  if (value.startsWith("#")) return "anchor"
  const url = new URL(value, origin)
  if (url.protocol === "mailto:") return "mail"
  return url.origin === origin && !framed ? "app" : "external"
}

// An inline SVG as an <img> source. An image never runs script or loads anything, so the SVG can
// be shown without being parsed as part of the page.
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
