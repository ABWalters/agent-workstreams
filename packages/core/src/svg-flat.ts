// A diagram's SVG with its CSS variables resolved, for a renderer that has none (react-native-svg).
// The hub's renderer (Pele) colours everything through `var(--x)` in attributes, with its own
// aliases declared on the root.

// What the client gives the renderer's theme variables, by name (`--pele-line`).
// `medium` is the face for heavier text: a client whose fonts are one per weight cannot find it
// from `font-weight`.
export type SvgTheme = { vars: Record<string, string>; font: string; medium?: string }

// The innermost var() first, so a fallback that is itself a var() resolves.
const VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/

function resolve(value: string, vars: Record<string, string>): string {
  let out = value
  for (let n = 0; n < 8 && VAR.test(out); n++) {
    out = out.replace(VAR, (_, name: string, fallback?: string) =>
      (vars[name] ?? fallback ?? "none").trim(),
    )
  }
  return out
}

export function flattenSvg(svg: string, theme: SvgTheme): string {
  const vars = { ...theme.vars }
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? ""
  const style = /\sstyle="([^"]*)"/.exec(root)?.[1] ?? ""
  for (const declaration of style.split(";")) {
    const at = declaration.indexOf(":")
    const name = declaration.slice(0, at).trim()
    if (at > 0 && name.startsWith("--")) vars[name] = resolve(declaration.slice(at + 1), vars)
  }
  // Text takes the client's font: the renderer knows no CSS font stack. It keeps its size.
  const size = /(?:^|;)\s*font:\s*([\d.]+)px/.exec(style)?.[1] ?? "16"
  const next = root
    .replace(/\s(style|class|font-family|font-size|color)="[^"]*"/g, "")
    .replace(/^<svg/, `<svg font-family="${theme.font}" font-size="${size}"`)
  const flat = svg
    .replace(root, () => next)
    .replace(/\sstyle="rx:([^";]*)"/g, ' rx="$1"')
    .replace(/="([^"]*var\([^"]*)"/g, (_, value: string) => `="${resolve(value, vars)}"`)
  return theme.medium
    ? flat.replace(/\sfont-weight="(?:500|600)"/g, ` font-family="${theme.medium}"`)
    : flat
}

// The drawing's own size, from width and height or else the viewBox. Null when it says neither.
export function svgSize(svg: string): { width: number; height: number } | null {
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? ""
  const length = (name: string) => {
    const found = new RegExp(`\\s${name}="([\\d.]+)(px)?"`).exec(root)
    return found ? Number(found[1]) : 0
  }
  const width = length("width")
  const height = length("height")
  if (width > 0 && height > 0) return { width, height }
  const box = /\sviewBox="([^"]*)"/
    .exec(root)?.[1]
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  const [, , w = 0, h = 0] = box ?? []
  return w > 0 && h > 0 ? { width: w, height: h } : null
}
