// What a server is called and which sign it has, wherever a client shows one.

export const OFFICIAL_NAME = "Official server"
export const NAME_MAX = 24

export type ServerSign = "official" | "own" | "cloud"
export type ServerLabel = {
  // What it is called: the name the user gave, or one from its address.
  name: string
  sign: ServerSign
  // Its sign says it all where space is short: the official server the user has not named.
  bare: boolean
}

type Named = { origin: string; hosted: boolean; name: string }

export const hostOf = (origin: string) => origin.replace(/^https?:\/\//, "")

export const cleanName = (text: string) =>
  text.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim()

// First words of a host name that say nothing about which server it is.
const GENERAL = new Set(["www", "app", "api", "hub", "server", "threads", "threadwrangler"])
const IP = /^(\d{1,3}(\.\d{1,3}){3}|\[[^\]]*\])(:\d+)?$/

// "garden-shed.example.net" reads "Garden shed". An IP address stays as it is.
export function defaultName(origin: string): string {
  const host = hostOf(origin)
  if (IP.test(host)) return host
  const labels = (host.split(":")[0] ?? "").split(".")
  while (labels.length > 2 && GENERAL.has(labels[0] ?? "")) labels.shift()
  const words = (labels[0] ?? "").replace(/[-_]+/g, " ").trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : host
}

// Every server's label, by address. Two unnamed servers never share a name: the later one in the
// list is numbered.
export function serverLabels(list: Named[], official: string | null): Map<string, ServerLabel> {
  const taken = new Set(list.map((s) => s.name).filter(Boolean))
  return new Map(
    list.map((s) => {
      const sign: ServerSign = s.origin === official ? "official" : s.hosted ? "cloud" : "own"
      if (s.name) return [s.origin, { name: s.name, sign, bare: false }]
      const base = sign === "official" ? OFFICIAL_NAME : defaultName(s.origin)
      let name = base
      for (let n = 2; taken.has(name); n++) name = `${base} ${n}`
      taken.add(name)
      return [s.origin, { name, sign, bare: sign === "official" }]
    }),
  )
}
