// A fenced code block: title bar with copy and expand, a number column that opens a comment on
// that line, long blocks folded to their first lines. Tokens are text nodes, never markup.

import { type Tok, tokText } from "@status-hub/pages/code-model"
import { createSignal, For, type JSX, onCleanup, Show } from "solid-js"
import { codeAnchor } from "../../shared/anchor.ts"
import "./code.css"

// How the page lets a code or diff row start a comment, and which anchors already have one.
export type LineComments = {
  commented: () => ReadonlySet<string>
  comment: (anchor: string, quote: string) => void
}

const FOLD_OVER = 400
const FOLD_SHOWS = 20

export const lineText = (toks: Tok[]) => toks.map(tokText).join("")

export function Toks(props: { toks: Tok[] }) {
  return (
    <For each={props.toks}>
      {(t) => (typeof t === "string" ? t : <span class={`tok-${t[0]}`}>{t[1]}</span>)}
    </For>
  )
}

// The frame shared by code and diffs: head with tools, then the body.
export function CodeShell(props: {
  title: string
  note?: string
  copy?: () => string
  tools?: JSX.Element
  children: JSX.Element
}) {
  const [max, setMax] = createSignal(false)
  const [copied, setCopied] = createSignal(false)
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMax(false)
  document.addEventListener("keydown", onKey)
  onCleanup(() => document.removeEventListener("keydown", onKey))
  const copy = async () => {
    await navigator.clipboard?.writeText(props.copy?.() ?? "").catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <figure class="code" data-max={max() ? "" : undefined}>
      <figcaption class="code-head">
        <span class="code-title">{props.title}</span>
        <Show when={props.note}>
          <span>{props.note}</span>
        </Show>
        {props.tools}
        <Show when={props.copy}>
          <button type="button" class="code-tool" onClick={copy}>
            {copied() ? "Copied" : "Copy"}
          </button>
        </Show>
        <button type="button" class="code-tool" onClick={() => setMax(!max())}>
          {max() ? "Close" : "Expand"}
        </button>
      </figcaption>
      <div class="code-body">{props.children}</div>
    </figure>
  )
}

export function CodeBlock(props: {
  n: number
  lang: string
  title?: string
  start: number
  hl: number[]
  lines: Tok[][]
  lc?: LineComments
}) {
  const [all, setAll] = createSignal(props.lines.length <= FOLD_OVER)
  const shown = () => (all() ? props.lines : props.lines.slice(0, FOLD_SHOWS))
  const hl = () => new Set(props.hl)
  return (
    <CodeShell
      title={props.title ?? (props.lang || "text")}
      note={props.title && props.lang ? props.lang : undefined}
      copy={() => props.lines.map(lineText).join("\n")}
    >
      <div class="code-scroll">
        <For each={shown()}>
          {(toks, i) => {
            const no = () => props.start + i()
            const anchor = () => codeAnchor(props.n, no())
            return (
              <div
                class="code-row"
                data-hl={hl().has(no()) ? "" : undefined}
                data-commented={props.lc?.commented().has(anchor()) ? "" : undefined}
              >
                <button
                  type="button"
                  class="code-n"
                  aria-label={`Comment on line ${no()}`}
                  disabled={!props.lc}
                  onClick={() => props.lc?.comment(anchor(), lineText(toks).slice(0, 500))}
                >
                  {no()}
                </button>
                <span class="code-t">
                  <Toks toks={toks} />
                </span>
              </div>
            )
          }}
        </For>
      </div>
      <Show when={!all()}>
        <button type="button" class="code-more" onClick={() => setAll(true)}>
          Show all {props.lines.length} lines
        </button>
      </Show>
    </CodeShell>
  )
}
