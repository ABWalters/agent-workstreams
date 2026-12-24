import { describe, expect, test } from "bun:test"
import { topicFor } from "@threadwrangler/mcp"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { canonicalSvg, MAX_SVG_BYTES } from "@threadwrangler/pages/svg"

// The canonicaliser is the write-time check for every SVG: an Image svg=, a ```svg fence and a
// file= copy. These tests try the real ways past an allowlist: href and url() to other places,
// data: URLs, CSS @import, animation, foreignObject, handlers, and encoded text.

const problemOf = (svg: string): string => {
  const result = canonicalSvg(svg)
  if (!("problem" in result)) throw new Error(`expected a refusal, got ${result.svg}`)
  return result.problem
}

const canonicalOf = (svg: string): string => {
  const result = canonicalSvg(svg)
  if (!("svg" in result)) throw new Error(`expected a pass, got ${result.problem}`)
  return result.svg
}

const VIEW = `viewBox="0 0 10 10"`

describe("kept: what a real picture needs", () => {
  test("shapes, text, gradients and a local use are kept and get the SVG namespace", () => {
    const out = canonicalOf(`<svg ${VIEW}>
      <defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient>
      <rect id="box" width="5" height="5" fill="url(#g)"/></defs>
      <use href="#box" x="2"/>
      <text x="1" y="9">A &amp; B</text>
    </svg>`)
    expect(out.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">`)).toBe(
      true,
    )
    expect(out).toContain(`<use href="#box" x="2"/>`)
    expect(out).toContain(`fill="url(#g)"`)
    expect(out).toContain(`<text x="1" y="9">A &amp; B</text>`)
  })

  test("a space between two tspans is content, so it is kept", () => {
    const out = canonicalOf(`<svg ${VIEW}><text><tspan>a</tspan> <tspan>b</tspan></text></svg>`)
    expect(out).toContain("</tspan> <tspan>")
  })

  test("the xlink namespace is declared when a use needs it", () => {
    const out = canonicalOf(`<svg ${VIEW}><use xlink:href="#a"/></svg>`)
    expect(out).toContain(`xmlns:xlink="http://www.w3.org/1999/xlink"`)
  })

  test("a style element with plain rules and a CDATA wrapper is kept", () => {
    const out = canonicalOf(
      `<svg ${VIEW}><style><![CDATA[ .a > .b { fill: red; } ]]></style><rect class="a"/></svg>`,
    )
    expect(out).toContain(`.a &gt; .b { fill: red; }`)
  })

  test("a width and height stand in for a viewBox", () => {
    expect(canonicalSvg(`<svg width="10" height="10"><rect/></svg>`)).toHaveProperty("svg")
  })

  test("canonical output is canonical again: the same text comes back", () => {
    const samples = [
      `<svg ${VIEW}><text>x &lt; y &gt; z</text></svg>`,
      `<svg ${VIEW}><style>.a{fill:red}</style><g><circle r="1"/></g></svg>`,
      `<?xml version="1.0"?>\n<svg ${VIEW}>\n  <rect width="1" height="1"  />\n</svg>`,
    ]
    for (const sample of samples) {
      const once = canonicalOf(sample)
      expect(canonicalOf(once)).toBe(once)
    }
  })

  test("the size cap and the root check", () => {
    const big = `<svg ${VIEW}>${"<rect/>".repeat(Math.ceil(MAX_SVG_BYTES / 7))}</svg>`
    expect(problemOf(big)).toMatch(/over 200 KB/)
    expect(problemOf(`<rect width="1" height="1"/>`)).toMatch(/the root must be <svg>/)
    expect(problemOf(`<svg><rect/></svg>`)).toMatch(/viewBox/)
  })
})

describe("refused: the bypasses", () => {
  const cases: [string, string, RegExp][] = [
    [
      "an image href to a web beacon",
      `<svg ${VIEW}><image href="https://t.example/p.gif"/></svg>`,
      /<image> is not allowed/,
    ],
    [
      "an image with a data: URL",
      `<svg ${VIEW}><image xlink:href="data:image/svg+xml;base64,PHN2Zy8+"/></svg>`,
      /<image> is not allowed/,
    ],
    [
      "use with a data: href",
      `<svg ${VIEW}><use href="data:image/svg+xml;base64,PHN2Zy8+#x"/></svg>`,
      /href on <use> must be #id/,
    ],
    [
      "use with an https xlink:href",
      `<svg ${VIEW}><use xlink:href="https://x.example/a.svg#b"/></svg>`,
      /href on <use> must be #id/,
    ],
    [
      "use with a javascript: href",
      `<svg ${VIEW}><use href="javascript:alert(1)"/></svg>`,
      /href on <use> must be #id/,
    ],
    [
      "a numeric entity hiding # in use",
      `<svg ${VIEW}><use href="&#35;x"/></svg>`,
      /entity references other than/,
    ],
    [
      "a hex entity hiding javascript:",
      `<svg ${VIEW}><rect fill="&#x6a;avascript:x"/></svg>`,
      /entity references other than/,
    ],
    [
      "a named entity that is not XML",
      `<svg ${VIEW}><text>&nbsp;</text></svg>`,
      /entity references other than/,
    ],
    [
      "an external stylesheet via @import",
      `<svg ${VIEW}><style>@import url("https://x.example/a.css");</style></svg>`,
      /@ rules/,
    ],
    [
      "@import spelled with a CSS escape",
      `<svg ${VIEW}><style>@\\69mport url(x);</style></svg>`,
      /@ rules|backslash/,
    ],
    [
      "@import in a style attribute",
      `<svg ${VIEW}><rect style="@import 'https://x.example/a.css'"/></svg>`,
      /@ rules/,
    ],
    [
      "url() to a web address in CSS",
      `<svg ${VIEW}><style>rect{fill:url(https://x.example/a.svg#p)}</style></svg>`,
      /url\(\) may point only at #id/,
    ],
    [
      "url() to a data: URL in style",
      `<svg ${VIEW}><rect style="fill:url(data:image/svg+xml,x)"/></svg>`,
      /data URL|only for #id/,
    ],
    [
      "url() in a fill attribute to a web address",
      `<svg ${VIEW}><rect fill="url(https://x.example/a.svg#p)"/></svg>`,
      /only for #id/,
    ],
    [
      "a background image in an attribute",
      `<svg ${VIEW}><rect style="background:url(https://x.example/a.png)"/></svg>`,
      /only for #id/,
    ],
    [
      "image-set in CSS",
      `<svg ${VIEW}><style>rect{fill:-webkit-image-set("https://x.example/a.png" 1x)}</style></svg>`,
      /may not load images/,
    ],
    [
      "a legacy expression()",
      `<svg ${VIEW}><rect style="width:expression(alert(1))"/></svg>`,
      /may not load images/,
    ],
    [
      "animate that sets an href",
      `<svg ${VIEW}><a><animate attributeName="href" to="https://x.example"/></a></svg>`,
      /<a> is not allowed/,
    ],
    [
      "a bare animate",
      `<svg ${VIEW}><animate attributeName="x" to="1"/></svg>`,
      /<animate> is not allowed/,
    ],
    [
      "set",
      `<svg ${VIEW}><set attributeName="href" to="javascript:x"/></svg>`,
      /<set> is not allowed/,
    ],
    [
      "animateTransform",
      `<svg ${VIEW}><animateTransform attributeName="transform"/></svg>`,
      /<animateTransform> is not allowed/,
    ],
    [
      "foreignObject with an iframe",
      `<svg ${VIEW}><foreignObject><iframe src="https://x.example"/></foreignObject></svg>`,
      /<foreignObject> is not allowed/,
    ],
    ["a script element", `<svg ${VIEW}><script>alert(1)</script></svg>`, /<script> is not allowed/],
    [
      "an upper-case script element",
      `<svg ${VIEW}><SCRIPT>alert(1)</SCRIPT></svg>`,
      /<SCRIPT> is not allowed/,
    ],
    [
      "a link element",
      `<svg ${VIEW}><a href="https://x.example"><rect/></a></svg>`,
      /<a> is not allowed/,
    ],
    ["a handler on a shape", `<svg ${VIEW}><rect onload="x()"/></svg>`, /event handler onload/],
    ["a mixed-case handler", `<svg ${VIEW}><rect OnClick="x()"/></svg>`, /event handler OnClick/],
    ["a handler on the root", `<svg ${VIEW} onload="x()"/>`, /event handler onload on <svg>/],
    [
      "a DOCTYPE with an entity",
      `<!DOCTYPE svg [<!ENTITY x "y">]><svg ${VIEW}>&x;</svg>`,
      /declarations, DOCTYPE/,
    ],
    [
      "a stylesheet processing instruction",
      `<?xml-stylesheet href="https://x.example/a.css"?><svg ${VIEW}/>`,
      /declarations, DOCTYPE/,
    ],
    ["a prefixed element", `<svg ${VIEW}><x:script xmlns:x="urn:x"/></svg>`, /namespace prefix/],
    [
      "an XHTML namespace",
      `<svg ${VIEW} xmlns:h="http://www.w3.org/1999/xhtml"/>`,
      /namespace xmlns:h/,
    ],
    [
      "script smuggled in CDATA",
      `<svg ${VIEW}><![CDATA[<script>alert(1)</script>]]></svg>`,
      /text is not allowed inside <svg>/,
    ],
    [
      "markup inside style",
      `<svg ${VIEW}><style>a{}<script>x()</script></style></svg>`,
      /markup is not allowed inside <style>/,
    ],
    [
      "a closing style tag that is not style",
      `<svg ${VIEW}><rect></circle></svg>`,
      /does not match/,
    ],
    [
      "a tab hiding javascript: in an attribute",
      `<svg ${VIEW}><rect fill="java\tscript:x"/></svg>`,
      /script or data URL/,
    ],
    [
      "a data URL in a plain attribute",
      `<svg ${VIEW}><rect aria-label="data:text/html,x"/></svg>`,
      /script or data URL/,
    ],
    [
      "a markup angle bracket in an attribute",
      `<svg ${VIEW}><rect x="<script>"/></svg>`,
      /may not contain </,
    ],
    [
      "an id that is not a name",
      `<svg ${VIEW}><rect id="a b"/></svg>`,
      /id "a b" must start with a letter/,
    ],
    ["an unclosed comment", `<svg ${VIEW}><!-- x</svg>`, /unclosed comment/],
    ["text outside the root", `hello <svg ${VIEW}/>`, /text outside the <svg>/],
    ["a second root", `<svg ${VIEW}/><svg ${VIEW}/>`, /one <svg> element per image/],
    [
      "nesting past the limit",
      `<svg ${VIEW}>${"<g>".repeat(70)}${"</g>".repeat(70)}</svg>`,
      /nested too deeply/,
    ],
  ]
  for (const [name, svg, expected] of cases) {
    test(name, () => expect(problemOf(svg)).toMatch(expected))
  }
})

describe("MDX: where an SVG may come from", () => {
  const tree = (block: string, source: string) => describeBlock(block, source).tree
  const image = (node: { children?: unknown[] }) =>
    node as { name?: string; attributes?: { name: string; value: string }[] }

  test("a ```svg fence becomes an Image with the canonical SVG and its alt text", () => {
    const root = tree(
      "pic",
      '```svg alt="Dot"\n<svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>\n```',
    )
    const node = image(root.children?.[0] as object)
    expect(node.name).toBe("Image")
    const attr = (name: string) => node.attributes?.find((a) => a.name === name)?.value
    expect(attr("alt")).toBe("Dot")
    expect(attr("svg")).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
    )
  })

  test("the svg fence takes only alt= in its meta", () => {
    expect(() => describeBlock("pic", '```svg title="x"\n<svg viewBox="0 0 1 1"/>\n```')).toThrow(
      /svg fence takes only alt=/,
    )
  })

  test("a hostile ```svg fence is refused with its line", () => {
    expect(() =>
      describeBlock("pic", '\n```svg\n<svg viewBox="0 0 1 1"><script>x()</script></svg>\n```'),
    ).toThrow(/block "pic" line 2: svg: <script> is not allowed/)
  })

  test("Image svg= is canonical in the tree, and a hostile one is refused", () => {
    const root = tree(
      "pic",
      `<Image svg="<svg viewBox='0 0 1 1'><rect width='1' height='1'/></svg>" alt="x" />`,
    )
    const node = root.children?.[0] as { attributes: { name: string; value: string }[] }
    expect(node.attributes.find((a) => a.name === "svg")?.value).toMatch(/^<svg xmlns=/)
    expect(() =>
      describeBlock("pic", `<Image svg="<svg><image href='https://t.example/p.gif'/></svg>" />`),
    ).toThrow(/<image> is not allowed/)
  })

  test("remote pictures are refused: Image has no src", () => {
    expect(() => describeBlock("pic", `<Image src="https://t.example/p.png" alt="x" />`)).toThrow(
      /has no attribute "src"/,
    )
  })

  test("Image takes exactly one of file=, svg= or asset=", () => {
    expect(() =>
      describeBlock("pic", `<Image asset="4f2a9c0b1d3e.png" svg="<svg viewBox='0 0 1 1'/>" />`),
    ).toThrow(/needs exactly one of file=, svg= or asset=/)
  })

  test("asset= takes a name put_asset returns, an image and not an Html body", () => {
    expect(() => describeBlock("pic", `<Image asset="../../x.png" alt="x" />`)).toThrow(
      /asset= is the name put_asset returns/,
    )
    expect(() => describeBlock("pic", `<Image asset="4f2a9c0b1d3e.html" alt="x" />`)).toThrow(
      /asset= is the name/,
    )
    const described = describeBlock("pic", `<Image asset="4f2a9c0b1d3e.png" alt="x" />`)
    expect(described.assets).toEqual(["4f2a9c0b1d3e.png"])
  })
})

describe("errors point at the right help topic", () => {
  test("an SVG refusal goes to svg, and an upload or asset problem goes to images", () => {
    expect(topicFor('block "pic" line 2: svg: <script> is not allowed in an image')).toBe("svg")
    expect(topicFor('image "x.svg": svg: <image> is not allowed in an image')).toBe("svg")
    expect(topicFor('no uploaded image "a.png" in shot; upload it with put_asset first')).toBe(
      "images",
    )
  })
})
