// A fenced code block: a number column that opens a comment on that line, long blocks folded to
// their first lines. A shell block is a terminal: prompts in place of numbers, and Copy takes the
// commands only. Tokens are text nodes, never markup.
import { type Tok, tokText } from "@status-hub/pages/code-model"
import { createMemo, createSignal, For, Show } from "solid-js"
import { codeAnchor } from "../../shared/anchor.ts"
import { isShell, readShell } from "../shell.ts"
import { CodeScroll, CodeShell } from "./CodeShell.tsx"

// How the page lets a code or diff row start a comment, and which anchors already have one.
export type LineComments = {
  commented: () => ReadonlySet<string>
  comment: (anchor: string, quote: string) => void
}

const FOLD_OVER = 400
const FOLD_SHOWS = 20
const PROSE = new Set(["md", "markdown", "mdx", "txt", "text", "plaintext"])

export const lineText = (toks: Tok[]) => toks.map(tokText).join("")

export function Toks(props: { toks: Tok[] }) {
  return (
    <For each={props.toks}>
      {(t) => (typeof t === "string" ? t : <span class={`tok-${t[0]}`}>{t[1]}</span>)}
    </For>
  )
}

// A line's tokens without its first `skip` characters (a typed prompt).
function after(toks: Tok[], skip: number): Tok[] {
  let left = skip
  return toks.flatMap((t): Tok[] => {
    const text = tokText(t)
    const cut = Math.min(left, text.length)
    left -= cut
    if (cut === 0) return [t]
    if (cut === text.length) return []
    return [typeof t === "string" ? text.slice(cut) : [t[0], text.slice(cut)]]
  })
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
  const term = createMemo(() =>
    isShell(props.lang) ? readShell(props.lang, props.lines.map(lineText)) : undefined,
  )
  const whole = () => props.lines.map(lineText).join("\n")
  return (
    <CodeShell
      title={props.title ?? (props.lang || "text")}
      note={props.title && props.lang ? props.lang : undefined}
      term={!!term()}
      wraps={!!term() || PROSE.has(props.lang)}
      copy={() => term()?.copy || whole()}
      copyLabel={term()?.copy ? "Copy commands" : "Copy"}
    >
      <CodeScroll>
        <For each={shown()}>
          {(toks, i) => {
            const no = () => props.start + i()
            const anchor = () => codeAnchor(props.n, no())
            const shell = () => term()?.lines[i()]
            return (
              <div
                class="code-row"
                data-kind={shell()?.kind}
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
                  <span class="code-no">{no()}</span>
                </button>
                <span class="code-t">
                  <Toks toks={shell() ? after(toks, shell()?.skip ?? 0) : toks} />
                </span>
              </div>
            )
          }}
        </For>
      </CodeScroll>
      <Show when={!all()}>
        <button type="button" class="code-more" onClick={() => setAll(true)}>
          Show all {props.lines.length} lines
        </button>
      </Show>
    </CodeShell>
  )
}
