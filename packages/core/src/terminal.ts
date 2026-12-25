// Reads a shell block line by line: which lines start a command (they get a prompt), which carry
// one on, which are comments or output, and what Copy should put on the clipboard.

import { type Tok, tokText } from "@threadwrangler/contract"

export type ShellKind = "cmd" | "cont" | "comment" | "blank" | "out"
// `skip` is how many characters of the line are a typed prompt, which the frame draws itself.
export type ShellLine = { kind: ShellKind; skip: number }

const PROMPT = /^(?:[\w.-]+@[\w.-]+[^$#%]*)?[$%] /
const ROOT_PROMPT = /^# /
const SHELLS = new Set(["sh", "console"])

export const isShell = (lang: string) => SHELLS.has(lang)

// What a command still waits for after a line: a quote, a here-document, an open block.
type Pending = { quote: string; heredoc: string; depth: number; joined: boolean }

const none = (): Pending => ({ quote: "", heredoc: "", depth: 0, joined: false })
const open = (p: Pending) => !!(p.quote || p.heredoc || p.depth > 0 || p.joined)

function read(line: string, p: Pending): Pending {
  if (p.heredoc) return { ...p, heredoc: line.trim() === p.heredoc ? "" : p.heredoc }
  let quote = p.quote
  let code = ""
  // Set only by a `<<` that is neither quoted nor commented out.
  let heredoc = ""
  for (let i = 0; i < line.length; i++) {
    const c = line.charAt(i)
    if (c === "\\" && quote !== "'") i++
    else if (quote) {
      if (c === quote) quote = ""
    } else if (c === "'" || c === '"') {
      quote = c
      code += "_"
    } else if (c === "#" && /(^|\s)$/.test(line.slice(0, i))) break
    else {
      if (c === "<" && line.charAt(i - 1) !== "<") {
        heredoc ||= /^<<-?\s*["']?([A-Za-z_]\w*)/.exec(line.slice(i))?.[1] ?? ""
      }
      code += c
    }
  }
  const count = (re: RegExp) => code.match(re)?.length ?? 0
  const depth =
    p.depth +
    count(/(^|[;&|]\s*)(if|for|while|until|case)\b/g) -
    count(/(^|;)\s*(done|fi|esac)\b/g) +
    count(/[{(]\s*$/g) -
    count(/^\s*[})]/g)
  const slashes = /\\*$/.exec(line)?.[0].length ?? 0
  return {
    quote,
    heredoc,
    depth: Math.max(0, depth),
    joined: (!quote && slashes % 2 === 1) || /(\||&&)\s*$/.test(code),
  }
}

export function readShell(lang: string, lines: string[]): { lines: ShellLine[]; copy: string } {
  const first = lines.find((l) => l.trim() && !l.startsWith("#"))
  const dollar = lines.some((l) => PROMPT.test(l))
  const typed =
    lang === "console"
      ? dollar || lines.some((l) => ROOT_PROMPT.test(l))
      : !!first && PROMPT.test(first)
  const prompt = dollar ? PROMPT : ROOT_PROMPT
  const script = lines[0]?.startsWith("#!") ?? false
  const copy: string[] = []
  let pending = none()
  // Whether this command's later lines show the shell's `> ` prompt; its first one tells.
  let ps2: boolean | undefined
  const out = lines.map((line): ShellLine => {
    const more = open(pending)
    let skip = 0
    let kind: ShellKind
    if (typed) {
      const head = more ? undefined : prompt.exec(line)?.[0]
      if (head) {
        kind = "cmd"
        skip = head.length
        ps2 = undefined
      } else if (more) {
        kind = "cont"
        const prompted = /^>( |$)/.exec(line)?.[0]
        ps2 ??= !!prompted
        skip = ps2 ? (prompted?.length ?? 0) : 0
      } else if (line.startsWith("#")) kind = "comment"
      else kind = line.trim() ? "out" : "blank"
    } else if (more) kind = "cont"
    else if (!line.trim()) kind = "blank"
    else kind = line.trimStart().startsWith("#") ? "comment" : "cmd"
    if (kind === "cmd" || kind === "cont") {
      copy.push(line.slice(skip))
      pending = read(line.slice(skip), pending)
    } else if (!typed && (kind === "blank" || script)) copy.push(line)
    return { kind, skip }
  })
  return { lines: out, copy: copy.join("\n").trim() }
}

export const lineText = (toks: Tok[]) => toks.map(tokText).join("")

// A line's tokens without its first `skip` characters (a typed prompt).
export function withoutPrompt(toks: Tok[], skip: number): Tok[] {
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
