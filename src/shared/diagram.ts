// Checks a rendered diagram's SVG before it is inserted into the page. Pele escapes label text, so
// a label such as `<script>` arrives as plain text; these patterns match real markup only (a tag,
// an attribute, a URL), never text, so a harmless label that mentions "onload=" is not rejected.
// Shared by the server (write time) and the viewer (defence in depth before innerHTML).
const UNSAFE: [RegExp, string][] = [
  [/<\s*(script|foreignObject|iframe|object|embed)\b/i, "script or embedded content"],
  [/<[^>]*\son[a-z]+\s*=/i, "an event handler attribute"],
  [/=\s*["']?\s*(javascript|vbscript|data):/i, "a script or data URL"],
]

// The reason an SVG is unsafe to insert, or null when it is safe.
export function unsafeSvg(svg: string): string | null {
  const hit = UNSAFE.find(([pattern]) => pattern.test(svg))
  return hit ? `contains ${hit[1]}` : null
}
