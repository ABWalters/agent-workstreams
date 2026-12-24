/** A small syntax highlighter: comments, strings, numbers and keywords for the languages doc-code lists. */

export type TokenKind = "kw" | "str" | "num" | "cm" | ""
export interface Token {
  kind: TokenKind
  text: string
}

const words = (list: string) => String.raw`\b(?:${list.split(" ").join("|")})\b`

const STRING = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`
const TEMPLATE = String.raw`\`(?:\\[\s\S]|[^\`\\])*\``
const NUMBER = String.raw`\b\d+(?:\.\d+)?\b`
const C_COMMENT = String.raw`//[^\n]*|/\*[\s\S]*?\*/`

// A `/` starts a regex literal only after an operator or an opening bracket.
const REGEX = String.raw`(?<=[(=,:?!&|{;]\s*)/(?![/*])(?:\\.|\[[^\]\n]*\]|[^/\\\n\[])+/[dgimsuvy]*`

const JS_WORDS = words(
  "const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this null undefined true false void yield static interface type enum implements readonly as",
)

/** Each language is one regex whose named groups are token kinds. */
const GRAMMAR: Record<string, string> = {
  js: `(?<cm>${C_COMMENT})|(?<str>${STRING}|${TEMPLATE}|${REGEX})|(?<num>${NUMBER})|(?<kw>${JS_WORDS})`,
  json: `(?<str>${STRING})|(?<num>-?${NUMBER})|(?<kw>${words("true false null")})`,
  html: String.raw`(?<cm><!--[\s\S]*?-->)|(?<str>${STRING})|(?<kw></?[a-zA-Z][\w-]*|/?>)`,
  css: `(?<cm>/\\*[\\s\\S]*?\\*/)|(?<str>${STRING})|(?<kw>@[\\w-]+|--[\\w-]+)|(?<num>-?\\d*\\.?\\d+(?:px|rem|em|%|ms|s|vh|vw)?)`,
  sh: `(?<cm>(?<![^\\s])#[^\\n]*)|(?<str>${STRING})|(?<kw>${words("if then else elif fi for do done while case esac function in export set echo cd exit return")}|\\$\\w+|\\$\\{[^}]*\\})|(?<num>${NUMBER})`,
}
GRAMMAR.console = GRAMMAR.sh
GRAMMAR.ts = GRAMMAR.js
GRAMMAR.tsx = GRAMMAR.js
GRAMMAR.xml = GRAMMAR.html
GRAMMAR.py = `(?<cm>#[^\\n]*)|(?<str>"{3}[\\s\\S]*?"{3}|'{3}[\\s\\S]*?'{3}|${STRING})|(?<num>${NUMBER})|(?<kw>${words(
  "def class return if elif else for while in not and or is import from as with try except finally raise lambda yield await async None True False pass break continue global nonlocal assert del",
)}|@[\\w.]+)`
GRAMMAR.java = `(?<cm>${C_COMMENT})|(?<str>${STRING})|(?<num>${NUMBER})|(?<kw>${words(
  "public private protected static final class interface enum record extends implements new return if else for while do switch case break continue try catch finally throw throws import package void int long boolean double this null true false var default abstract sealed permits",
)}|@\\w+)`
GRAMMAR.yaml = `(?<cm>(?<![^\\s])#[^\\n]*)|(?<str>${STRING})|(?<kw>[\\w.-]+(?=:(?:\\s|$)))|(?<num>${NUMBER})`
GRAMMAR.yml = GRAMMAR.yaml

const compiled = new Map<string, RegExp>()
const grammar = (lang: string): RegExp | null => {
  if (!GRAMMAR[lang]) return null
  if (!compiled.has(lang)) compiled.set(lang, new RegExp(GRAMMAR[lang], "g"))
  return compiled.get(lang)!
}

/** Highlights `code`, returning the tokens of each line (a token never spans lines). */
export function highlight(lang: string, code: string): Token[][] {
  const lines: Token[][] = [[]]
  const push = (kind: TokenKind, text: string) => {
    text.split("\n").forEach((part, i) => {
      if (i) lines.push([])
      if (part) lines[lines.length - 1].push({ kind, text: part })
    })
  }

  const re = grammar(lang)
  if (!re) {
    push("", code)
    return lines
  }
  re.lastIndex = 0
  let last = 0
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m[0] === "") {
      re.lastIndex++
      continue
    }
    push("", code.slice(last, m.index))
    const kind = (Object.keys(m.groups ?? {}).find((k) => m.groups![k] !== undefined) ??
      "") as TokenKind
    push(kind, m[0])
    last = m.index + m[0].length
  }
  push("", code.slice(last))
  return lines
}
