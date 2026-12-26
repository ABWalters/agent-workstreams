// The restricted MDX dialect. Parsing and validation only: no filesystem, no evaluation. Blocks
// are stored as MDX text and turned into a plain tree that the viewer renders with Solid, so an
// agent's MDX never runs as code.
import type {
  AskSpec,
  GroupedAsk,
  Interactive,
  MessageSpec,
  Option,
  StepSpec,
  TreeNode,
} from "@threadwrangler/contract"
import { expectMinutes } from "@threadwrangler/pages/work"
import { fenceNode } from "./code.ts"
import { type Node as GfmNode, resolveGfm } from "./gfm.ts"
import { componentLimit, type Written } from "./limits.ts"
import { renderDiagram } from "./mermaid.ts"
import { contentProblem, MESSAGE_LIMITS } from "./message-text.ts"
import { parseMdx } from "./parse.ts"
import { parseRequirements, RequirementsError } from "./requirements.ts"
import { canonicalSvg } from "./svg.ts"

export class BlockError extends Error {
  constructor(
    readonly block: string,
    readonly line: number | null,
    message: string,
  ) {
    super(
      line === null ? `block "${block}": ${message}` : `block "${block}" line ${line}: ${message}`,
    )
  }
}

type AttrKind = "text" | "flag"
type Spec = {
  attrs: Record<string, { kind: AttrKind; required?: boolean }>
  children: "markdown" | "options" | "asks" | "decisions" | "steps" | "none"
  inside?: "Ask" | "Steps"
  agent: boolean
}

export const COMPONENTS: Record<string, Spec> = {
  Notification: { attrs: {}, children: "markdown", agent: true },
  Ask: {
    attrs: {
      question: { kind: "text", required: true },
      id: { kind: "text" },
      multi: { kind: "flag" },
      // Deprecated: every Ask offers a typed answer. Accepted and ignored.
      allowText: { kind: "flag" },
    },
    children: "options",
    agent: true,
  },
  Asks: { attrs: { title: { kind: "text" } }, children: "asks", agent: true },
  Option: {
    attrs: { id: { kind: "text", required: true }, recommended: { kind: "flag" } },
    children: "markdown",
    inside: "Ask",
    agent: true,
  },
  ActionRequired: {
    attrs: { label: { kind: "text", required: true } },
    children: "markdown",
    agent: true,
  },
  Image: {
    attrs: {
      file: { kind: "text" },
      svg: { kind: "text" },
      // A picture put_asset uploaded to this thread.
      asset: { kind: "text" },
      alt: { kind: "text" },
    },
    children: "none",
    agent: true,
  },
  // A sandboxed HTML page in a frame. Written inline it is rewritten to this form by hub/html.ts.
  Html: {
    attrs: { file: { kind: "text", required: true }, height: { kind: "text" } },
    children: "none",
    agent: true,
  },
  // A unified diff kept as a file: too big for a fence (the block cap is 64 KB). The hub imports it
  // like an image and the viewer parses it on screen.
  Diff: {
    attrs: {
      file: { kind: "text", required: true },
      title: { kind: "text" },
      fold: { kind: "text" },
    },
    children: "none",
    agent: true,
  },
  // A settled question, written by the agent once it has acted on the answer. Never answerable:
  // it is not an Ask, so it does not count as needing you. `answer` is its children.
  Decision: {
    attrs: {
      question: { kind: "text", required: true },
      by: { kind: "text", required: true },
      at: { kind: "text", required: true },
      reason: { kind: "text" },
      actedOn: { kind: "text" },
      supersededBy: { kind: "text" },
    },
    children: "markdown",
    agent: true,
  },
  // A compact list of Decisions; its children are Decision elements only.
  Decisions: { attrs: {}, children: "decisions", agent: true },
  // A proposed plan (C7 lines): one Step per line, each with who and when. The user can
  // leave a step out; a Steps block asks nothing, so it never counts as needing you.
  Steps: { attrs: {}, children: "steps", agent: true },
  Step: {
    attrs: { who: { kind: "text" }, when: { kind: "text" } },
    children: "markdown",
    inside: "Steps",
    agent: true,
  },
  // An email or chat message the agent wants to send; its text is the one ```text fence inside.
  Message: {
    attrs: {
      type: { kind: "text", required: true },
      to: { kind: "text", required: true },
      subject: { kind: "text" },
      app: { kind: "text" },
      link: { kind: "text" },
      send: { kind: "text", required: true },
      sent: { kind: "text" },
      failed: { kind: "text" },
    },
    children: "markdown",
    agent: true,
  },
  // What the agent is doing now. It never asks for anything; the agent replaces it with the result.
  WorkInProgress: {
    attrs: { title: { kind: "text", required: true }, expect: { kind: "text" } },
    children: "markdown",
    agent: true,
  },
  Finished: { attrs: {}, children: "none", agent: false },
}

// The plain HTML tags Markdown may use, and the attributes each may carry. Everything else is
// rejected, so no raw HTML reaches the page: the viewer renders these as its own elements.
export const HTML_TAGS: Record<string, string[]> = {
  details: ["open"],
  summary: [],
  br: [],
  kbd: [],
  sub: [],
  sup: [],
}
// Components that take part in the page's answers: never inside a collapsible <details>.
const NOT_IN_DETAILS = new Set([
  "Ask",
  "Asks",
  "ActionRequired",
  "Steps",
  "Finished",
  "WorkInProgress",
  "Message",
])

function checkHtmlTag(block: string, node: Mdx, parent: string | null) {
  const name = node.name ?? ""
  for (const attr of node.attributes ?? []) {
    if (attr.type !== "mdxJsxAttribute" || !attr.name || !HTML_TAGS[name]?.includes(attr.name)) {
      const allowed = HTML_TAGS[name]?.length
        ? `only ${HTML_TAGS[name]?.join(", ")}`
        : "no attributes"
      fail(block, node, `<${name}> takes ${allowed}`)
    }
    const v = attr.value
    if (v !== null && v !== undefined && v !== "true") fail(block, node, `${attr.name} is a flag`)
  }
  if (name === "br" && node.children?.length) fail(block, node, "<br> takes no content: <br />")
  if (name === "summary" && parent !== "details") {
    fail(block, node, "<summary> must be the first thing inside <details>")
  }
  if (name === "details") {
    const find = (n: Mdx): Mdx | undefined =>
      (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") &&
      NOT_IN_DETAILS.has(n.name ?? "")
        ? n
        : (n.children ?? []).map(find).find(Boolean)
    const bad = find(node)
    if (bad) fail(block, bad, `<${bad.name}> cannot sit inside <details>`)
  }
}

// An image already imported into the workflow's assets: the name the hub writes back.
const ASSET = /^[a-f0-9]{12}\.(png|jpe?g|gif|webp|svg|html|diff)$/
// An uploaded picture (asset= and the fence name): images only, never an Html body.
export const IMAGE_ASSET = /^[a-f0-9]{12}\.(png|jpe?g|gif|webp|svg)$/
const OPTION_ID = /^[a-z0-9][a-z0-9-]{0,39}$/
export const HTML_HEIGHT = /^(4\d|[5-9]\d|\d{3}|1\d{3}|2000)$/

export type Described = {
  kind: string
  tree: TreeNode
  interactive: Interactive | null
  // The lines of a <Steps> block, in order; empty for any other block.
  steps: StepSpec[]
  images: { file: string; start: number; end: number }[]
  // The asset names of <Image asset=> elements; the hub checks each is on the thread.
  assets: string[]
}

type Pos = { start: { line: number; offset: number }; end: { offset: number } }
type Attr = {
  type: string
  name?: string
  value?: string | null | { type: string }
  position?: Pos
}
type Mdx = {
  type: string
  name?: string | null
  attributes?: Attr[]
  children?: Mdx[]
  position?: Pos
  value?: string
  lang?: string | null
  meta?: string | null
  svg?: string
  narrow?: string | undefined
}

// `limits` applies the write-time length limits (limits.ts). Reads never set it, so a stored block
// that is over a limit still loads.
export function describeBlock(
  block: string,
  source: string,
  opts: { internal?: boolean; limits?: boolean } = {},
): Described {
  const root = parseMdxOrThrow(block, source)
  const top = root.children as Mdx[]
  const interactives: { name: string; node: Mdx }[] = []
  const images: Described["images"] = []
  const assets: string[] = resolveGfm(
    root as unknown as GfmNode,
    block,
    (node, message) => {
      throw new BlockError(block, node.position?.start.line ?? null, message)
    },
    IMAGE_ASSET,
    opts.limits === true,
  )
  let fences = 0
  const check = (node: Mdx, parent: string | null) => {
    if (node.type === "code" && node.lang === "mermaid") {
      checkDiagram(block, node)
      return
    }
    if (node.type === "code" && node.lang === "svg") {
      checkSvgFence(block, node)
      return
    }
    // A read leaves a fence it cannot draw as code, so a stored block always loads.
    if (node.type === "code" && node.lang === "gherkin") {
      if (checkRequirements(block, node, opts.limits === true)) return
    }
    if (node.type === "code") {
      fenceNode(node as never, ++fences, (line, message) => {
        throw new BlockError(block, line, message)
      })
      return
    }
    if (node.type === "mdxjsEsm") fail(block, node, "import and export are not allowed")
    if (node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
      fail(block, node, "{expressions} are not allowed")
    }
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      const name = node.name ?? ""
      if (name in HTML_TAGS) {
        checkHtmlTag(block, node, parent)
        for (const child of node.children ?? []) check(child, name)
        return
      }
      const spec = COMPONENTS[name]
      // A stored <Status> from before the block was removed still loads: its element stays in the
      // tree, which the renderers draw as nothing, and its children still show. Writes are checked
      // with limits, so the agent cannot write one.
      if (name === "Status" && !opts.limits) {
        for (const child of node.children ?? []) check(child, parent)
        return
      }
      if (!spec) fail(block, node, `<${name || "fragment"}> is not an allowed component`)
      if (name === "Finished" && !opts.internal)
        fail(block, node, "<Finished> is set by finish_thread")
      if (spec.inside && parent !== spec.inside)
        fail(block, node, `<${name}> must sit inside <${spec.inside}>`)
      checkAttributes(block, node, spec, opts.limits !== true)
      if (opts.limits) {
        const problem = componentLimit(writtenOf(node, name))
        if (problem) fail(block, node, problem)
      }
      const grouped = name === "Ask" && parent === "Asks"
      if (
        name === "Asks" ||
        name === "ActionRequired" ||
        name === "Message" ||
        (name === "Ask" && !grouped)
      ) {
        interactives.push({ name, node })
      }
      if (name === "Image" || name === "Html" || name === "Diff") collectImage(block, node, images)
      if (name === "Image" && attrValue(node, "asset") !== undefined) {
        assets.push(attrValue(node, "asset") ?? "")
      }
      if (name === "Diff")
        node.attributes?.push({ type: "mdxJsxAttribute", name: "n", value: String(++fences) })
      if (name === "Ask") checkAsk(block, node, grouped)
      if (name === "Asks") checkAsks(block, node)
      if (name === "Message") checkMessage(block, node)
      if (name === "WorkInProgress") checkWork(block, node, parent, top)
      if (name === "Decisions") checkDecisions(block, node)
      if (name === "Decision") checkDecision(block, node)
      if (name === "Steps") checkSteps(block, node)
      if (name === "Step" && !plainText(node).trim()) fail(block, node, "<Step> needs its text")
      if (spec.children === "none" && node.children?.length) {
        fail(block, node, `<${name}> takes no content`)
      }
      // The text of a message is what gets sent: it stays as written, not parsed as code.
      if (name === "Image" || name === "Html" || name === "Diff" || name === "Message") return
      for (const child of node.children ?? []) check(child, name)
      return
    }
    for (const child of node.children ?? []) check(child, parent)
  }
  for (const node of top) check(node, null)
  const extra = interactives[1]
  if (extra) fail(block, extra.node, "one Ask, ActionRequired or Message per block")
  // A one-line Decision parses inside a paragraph; it still names the block.
  const first =
    top.find((n) => n.type === "mdxJsxFlowElement") ??
    top
      .flatMap((n) => (n.type === "paragraph" ? (n.children ?? []) : []))
      .find((n) => isDecision(n))
  const kind = first?.name && COMPONENTS[first.name] ? first.name : "markdown"
  return {
    kind,
    tree: serialize(root as unknown as Mdx) as TreeNode,
    interactive: interactives[0] ? describeInteractive(interactives[0].node) : null,
    steps: stepsOf(top),
    images,
    assets,
  }
}

// What one component says, for the length limits: its attributes, trimmed plain text and list items.
function writtenOf(node: Mdx, name: string): Written {
  const attrs: Record<string, string | undefined> = {}
  for (const attr of node.attributes ?? []) {
    if (attr.name) attrs[attr.name] = attrValue(node, attr.name)
  }
  const items = (node.children ?? [])
    .filter((c) => c.type === "list")
    .reduce((count, list) => count + (list.children?.length ?? 0), 0)
  return { name, attrs, text: plainText(node).trim(), items }
}

// <Steps> holds only <Step>s, at least one. A Step may sit on its own line, which the parser may
// wrap in a paragraph, so both shapes are looked at.
const isStep = (n: Mdx) =>
  (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") && n.name === "Step"

function stepNodes(node: Mdx): Mdx[] {
  return (node.children ?? []).flatMap((c) => (c.type === "paragraph" ? (c.children ?? []) : [c]))
}

function checkSteps(block: string, node: Mdx) {
  const kids = stepNodes(node)
  const stray = kids.find((c) => !isStep(c) && !(c.type === "text" && !c.value?.trim()))
  if (stray) fail(block, stray, "<Steps> holds only <Step>s")
  if (!kids.some(isStep)) fail(block, node, "<Steps> needs at least one <Step>")
}

// A step's id comes from its content (who, time and text), not its position, so a step the user
// left out stays out when the plan is reordered. Identical lines get a counter: step-<hash>-2.
function stepsOf(top: Mdx[]): StepSpec[] {
  const steps = top.find((n) => n.type === "mdxJsxFlowElement" && n.name === "Steps")
  if (!steps) return []
  const seen = new Map<string, number>()
  return stepNodes(steps)
    .filter(isStep)
    .map((step) => {
      const who = attrValue(step, "who")
      const when = attrValue(step, "when")
      const text = plainText(step).trim()
      const content = `${who ?? ""}|${when ?? ""}|${text}`
      const n = (seen.get(content) ?? 0) + 1
      seen.set(content, n)
      return {
        id: `step-${contentHash(content)}${n > 1 ? `-${n}` : ""}`,
        text,
        ...(who ? { who } : {}),
        ...(when ? { when } : {}),
      }
    })
}

// FNV-1a, 32 bits: a short stable id that needs no crypto module (the viewer bundles this file).
function contentHash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, "0")
}

export function parseMdxOrThrow(block: string, source: string): Mdx {
  try {
    return parseMdx(source) as unknown as Mdx
  } catch (error) {
    const e = error as { line?: number; reason?: string; message: string }
    throw new BlockError(block, e.line ?? null, e.reason ?? e.message)
  }
}

// A fenced mermaid block becomes a "mermaid" node holding its SVG. Pele's line counts from the
// first line of the diagram, one below the fence.
function checkDiagram(block: string, node: Mdx) {
  const start = node.position?.start.line ?? 0
  const rendered = renderDiagram(node.value ?? "")
  if ("problem" in rendered) {
    throw new BlockError(
      block,
      rendered.line ? start + rendered.line : start,
      `mermaid ${rendered.problem}`,
    )
  }
  node.type = "mermaid"
  node.svg = rendered.svg
  node.narrow = rendered.narrow
}

// A fenced gherkin block becomes a "requirements" tree. A write rejects one that does not parse.
function checkRequirements(block: string, node: Mdx, writing: boolean): boolean {
  const start = node.position?.start.line ?? 0
  try {
    if (node.meta?.trim()) throw new RequirementsError(0, "takes no options after the word")
    const tree = parseRequirements(node.value ?? "")
    node.type = tree.type
    node.children = tree.children as Mdx[]
    delete node.value
    delete node.lang
    delete node.meta
    return true
  } catch (error) {
    if (!(error instanceof RequirementsError)) throw error
    if (!writing) return false
    throw new BlockError(block, start + error.line, `gherkin ${error.message}`)
  }
}

function fail(block: string, node: Mdx, message: string): never {
  throw new BlockError(block, node.position?.start.line ?? null, message)
}

// `reading` is a stored block: an old <Step owner=> loads and its owner is ignored. A write is refused.
function checkAttributes(block: string, node: Mdx, spec: Spec, reading: boolean) {
  const name = node.name ?? ""
  const seen = new Set<string>()
  for (const attr of node.attributes ?? []) {
    if (attr.type !== "mdxJsxAttribute" || !attr.name) {
      fail(block, node, `<${name}> takes only plain attributes, not {expressions}`)
    }
    const key = attr.name
    const value = attr.value
    if (value !== null && value !== undefined && typeof value !== "string") {
      fail(block, node, `${key}= on <${name}> must be a plain string`)
    }
    if (name === "Step" && key === "owner") {
      if (reading) continue
      fail(block, node, `<Step> has no attribute "owner": write who= instead`)
    }
    const rule = spec.attrs[key]
    if (!rule) fail(block, node, `<${name}> has no attribute "${key}"`)
    if (
      rule.kind === "flag" &&
      value !== null &&
      value !== undefined &&
      value !== "true" &&
      value !== "false"
    ) {
      fail(block, node, `${key} on <${name}> is a flag: write it bare or as "true"/"false"`)
    }
    seen.add(key)
  }
  for (const [key, rule] of Object.entries(spec.attrs)) {
    if (rule.required && !seen.has(key)) fail(block, node, `<${name}> needs ${key}=`)
  }
  if (name === "Html") {
    const height = attrValue(node, "height")
    if (height !== undefined && !HTML_HEIGHT.test(height))
      fail(block, node, "Html height is a whole number of pixels from 40 to 2000")
  }
  if (name === "Image") checkImage(block, node, seen)
}

// One source per Image. An svg= value is replaced by its canonical form, which is what the tree and
// the viewer get. An asset= name must have the shape put_asset returns; the hub checks it exists.
function checkImage(block: string, node: Mdx, seen: Set<string>) {
  const sources = ["file", "svg", "asset"].filter((key) => seen.has(key))
  if (sources.length !== 1) fail(block, node, "<Image> needs exactly one of file=, svg= or asset=")
  const svg = attrValue(node, "svg")
  if (svg !== undefined) {
    const canonical = canonicalSvg(svg)
    if ("problem" in canonical) fail(block, node, canonical.problem)
    const attr = (node.attributes ?? []).find((a) => a.name === "svg")
    if (attr) attr.value = canonical.svg
  }
  const asset = attrValue(node, "asset")
  if (asset !== undefined && !IMAGE_ASSET.test(asset)) {
    fail(block, node, "asset= is the name put_asset returns, such as 4f2a9c0b1d3e.png")
  }
}

// A fenced ```svg block is an Image: its text is the SVG and alt="…" in the fence's meta is the alt
// text. It becomes an <Image svg= alt=> element, so the viewer and the cards treat it the same.
const SVG_FENCE_META = /^(?:alt="([^"]*)")?$/
function checkSvgFence(block: string, node: Mdx) {
  const match = SVG_FENCE_META.exec((node.meta ?? "").trim())
  if (!match) fail(block, node, 'the svg fence takes only alt="…" after the word svg')
  const alt = match[1]
  if (alt !== undefined && alt.length > 300) fail(block, node, "alt is over 300 characters")
  const canonical = canonicalSvg(node.value ?? "")
  if ("problem" in canonical) fail(block, node, canonical.problem)
  const attributes: Attr[] = [{ type: "mdxJsxAttribute", name: "svg", value: canonical.svg }]
  if (alt !== undefined) attributes.push({ type: "mdxJsxAttribute", name: "alt", value: alt })
  node.type = "mdxJsxFlowElement"
  node.name = "Image"
  node.attributes = attributes
  node.children = []
  delete node.value
  delete node.lang
  delete node.meta
}

// An Option on its own line parses as an inline element inside a paragraph, so look one level in.
function optionsOf(node: Mdx): Mdx[] {
  return (node.children ?? [])
    .flatMap((c) => (c.type === "paragraph" ? (c.children ?? []) : [c]))
    .filter(isOption)
}

const isOption = (n: Mdx) =>
  (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") && n.name === "Option"

const isAsk = (n: Mdx) =>
  (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") && n.name === "Ask"

// A group: two or more Asks, each with its own id, so each can be answered and needs-you counted.
function checkAsks(block: string, node: Mdx) {
  const stray = (node.children ?? []).find(
    (c) => !isAsk(c) && !(c.type === "text" && !c.value?.trim()),
  )
  if (stray) fail(block, stray, "<Asks> holds only <Ask>s")
  const asks = (node.children ?? []).filter(isAsk)
  if (asks.length < 2)
    fail(block, node, "<Asks> needs at least two <Ask>s; a single question is a plain <Ask>")
  const ids = new Set<string>()
  for (const ask of asks) {
    const id = attrValue(ask, "id") ?? ""
    if (!OPTION_ID.test(id))
      fail(block, ask, `Ask id "${id}" must be lowercase letters, digits or dashes`)
    if (ids.has(id)) fail(block, ask, `Ask id "${id}" is used twice`)
    ids.add(id)
  }
}

function messageSpec(node: Mdx): MessageSpec {
  const attr = (name: string) => attrValue(node, name)
  const fence = (node.children ?? []).find((c) => c.type === "code")
  const channel = attr("type") as MessageSpec["channel"]
  return {
    channel,
    to: attr("to")?.trim() ?? "",
    ...(channel === "email" ? { subject: attr("subject")?.trim() ?? "" } : {}),
    body: fence?.value ?? "",
    send: attr("send") as MessageSpec["send"],
    ...(attr("app") ? { app: attr("app") } : {}),
    ...(attr("link") ? { link: attr("link") } : {}),
    ...(attr("sent") ? { sent: attr("sent") } : {}),
    ...(attr("failed") ? { failed: attr("failed") } : {}),
  }
}

function checkMessage(block: string, node: Mdx) {
  const kids = (node.children ?? []).filter((c) => c.type !== "text" || c.value?.trim())
  if (kids.length !== 1 || kids[0]?.type !== "code" || kids[0].lang !== "text")
    fail(block, node, "<Message> holds one ```text fence with the message and nothing else")
  const spec = messageSpec(node)
  if (spec.channel !== "email" && spec.channel !== "chat")
    fail(block, node, 'Message type= is "email" or "chat"')
  if (spec.send !== "agent" && spec.send !== "user")
    fail(block, node, 'Message send= is "agent" or "user"')
  if (spec.channel === "chat" && !spec.app) fail(block, node, "a chat <Message> needs app=")
  if (spec.channel === "chat" && attrValue(node, "subject") !== undefined)
    fail(block, node, "a chat <Message> has no subject=")
  if (spec.channel === "email" && (spec.app || spec.link))
    fail(block, node, "an email <Message> has no app= or link=")
  if (spec.link && !/^https:\/\/[^\s]+$/.test(spec.link))
    fail(block, node, "Message link= is an https address")
  if ((spec.app?.length ?? 0) > MESSAGE_LIMITS.app)
    fail(block, node, `app= is over ${MESSAGE_LIMITS.app} characters`)
  if ((spec.failed?.length ?? 0) > MESSAGE_LIMITS.failed)
    fail(block, node, `failed= is over ${MESSAGE_LIMITS.failed} characters`)
  if (spec.sent !== undefined && Number.isNaN(Date.parse(spec.sent)))
    fail(block, node, "Message sent= must be an ISO time")
  if (spec.sent && spec.failed) fail(block, node, "a message is sent= or failed=, not both")
  const problem = contentProblem(spec.channel, spec)
  if (problem) fail(block, node, problem)
}

// One WorkInProgress is a whole block, so its row can be timed, listed and replaced on its own.
function checkWork(block: string, node: Mdx, parent: string | null, top: Mdx[]) {
  // Written on one line it parses inside a paragraph, and would not count as work.
  if (parent !== null || top.length !== 1 || top[0] !== node)
    fail(block, node, "<WorkInProgress> must be the whole block")
  const kids = node.children ?? []
  if (kids.length > 1 || (kids[0] && kids[0].type !== "paragraph" && kids[0].type !== "text"))
    fail(block, node, "<WorkInProgress> holds one line of text")
  const expect = attrValue(node, "expect")
  if (expect !== undefined && expectMinutes(expect) === null)
    fail(block, node, 'WorkInProgress expect= is a length such as "30 min" or "2 h"')
}

// A Decision's actedOn is a link: an absolute web address or a path on this hub, never a script.
const LINK = /^(https?:\/\/|\/|#)[^\s]*$/

function checkDecision(block: string, node: Mdx) {
  const acted = attrValue(node, "actedOn")
  if (acted !== undefined && !LINK.test(acted))
    fail(block, node, "Decision actedOn= must be an http(s) address, a path or a #anchor")
  const at = attrValue(node, "at") ?? ""
  if (Number.isNaN(Date.parse(at))) fail(block, node, "Decision at= must be an ISO time")
}

// Decisions sit on consecutive lines, which the parser may wrap in a paragraph: look one level in.
const isDecision = (n: Mdx) =>
  (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement") && n.name === "Decision"

function checkDecisions(block: string, node: Mdx) {
  const kids = (node.children ?? []).flatMap((c) =>
    c.type === "paragraph" ? (c.children ?? []) : [c],
  )
  const stray = kids.find((c) => !isDecision(c) && !(c.type === "text" && !c.value?.trim()))
  if (stray) fail(block, stray, "<Decisions> holds only <Decision>s")
  if (!kids.some(isDecision)) fail(block, node, "<Decisions> needs at least one <Decision>")
}

function checkAsk(block: string, node: Mdx, grouped: boolean) {
  const hasId = attrValue(node, "id") !== undefined
  if (grouped && !hasId) fail(block, node, "<Ask> inside <Asks> needs id=")
  if (!grouped && hasId) fail(block, node, "id= on <Ask> is only for an Ask inside <Asks>")
  const options = optionsOf(node)
  if (options.length < 2) fail(block, node, "<Ask> needs at least two <Option>s")
  const ids = new Set<string>()
  for (const option of options) {
    const id = attrValue(option, "id") ?? ""
    if (!OPTION_ID.test(id))
      fail(block, option, `Option id "${id}" must be lowercase letters, digits or dashes`)
    if (ids.has(id)) fail(block, option, `Option id "${id}" is used twice`)
    ids.add(id)
  }
  const stray =
    (node.children ?? []).find((c) => c.type !== "paragraph" && !isOption(c)) ??
    (node.children ?? []).find(
      (c) =>
        c.type === "paragraph" && (c.children ?? []).some((k) => !isOption(k) && k.value?.trim()),
    )
  if (stray) fail(block, stray, "<Ask> holds only <Option>s; put the question in question=")
}

function collectImage(block: string, node: Mdx, out: Described["images"]) {
  const file = attrValue(node, "file")
  if (file === undefined || ASSET.test(file)) return
  const attr = (node.attributes ?? []).find((a) => a.name === "file")
  if (!attr?.position) fail(block, node, `<${node.name} file=> needs a plain string path`)
  if (!file.startsWith("/")) fail(block, node, `<${node.name} file=> needs an absolute path`)
  out.push({ file, start: attr.position.start.offset, end: attr.position.end.offset })
}

export function attrValue(node: Mdx, name: string): string | undefined {
  const attr = (node.attributes ?? []).find((a) => a.name === name)
  if (!attr) return undefined
  return typeof attr.value === "string" ? attr.value : attr.value === null ? "true" : undefined
}

function describeInteractive(node: Mdx): Interactive {
  if (node.name === "ActionRequired") {
    return {
      type: "action",
      label: attrValue(node, "label") ?? "Done",
      body: plainText(node).trim(),
    }
  }
  if (node.name === "Message") return { type: "message", ...messageSpec(node) }
  if (node.name === "Asks") {
    const asks: GroupedAsk[] = (node.children ?? []).filter(isAsk).map((ask) => ({
      id: attrValue(ask, "id") ?? "",
      ...describeAsk(ask),
    }))
    return { type: "asks", title: attrValue(node, "title") ?? "", asks }
  }
  return { type: "ask", ...describeAsk(node) }
}

function describeAsk(node: Mdx): AskSpec {
  const options: Option[] = optionsOf(node).map((option) => ({
    id: attrValue(option, "id") ?? "",
    label: plainText(option) || (attrValue(option, "id") ?? ""),
    recommended: attrValue(option, "recommended") === "true",
  }))
  return {
    question: attrValue(node, "question") ?? "",
    multi: attrValue(node, "multi") === "true",
    allowText: attrValue(node, "allowText") === "true",
    options,
  }
}

function plainText(node: Mdx): string {
  if (node.value !== undefined && node.type !== "mdxJsxFlowElement") return node.value
  return (node.children ?? []).map(plainText).join("")
}

function serialize(node: Mdx): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === "position" || key === "data") continue
    if (key === "children" && Array.isArray(value)) out.children = (value as Mdx[]).map(serialize)
    else if (key === "attributes" && Array.isArray(value)) {
      out.attributes = (value as Attr[])
        .filter((a) => a.type === "mdxJsxAttribute")
        .map((a) => ({ name: a.name, value: typeof a.value === "string" ? a.value : null }))
    } else out[key] = value
  }
  return out
}
