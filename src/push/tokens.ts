// The phones that asked for a push, in push.json in the data root. The hub has no sign-in, so
// anyone who can reach it can register: the list is small, strictly checked, and the oldest entry
// makes way for a new one (a real phone registers again the next time its app opens). The salt
// makes the thread reference in a push impossible to guess from a title. Each phone may give its
// own name for this server, used as the title of its notifications. The server's id tells a phone
// with several servers which one a push or a link is from.
import { createHmac, randomBytes } from "node:crypto"
import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { HubError } from "@threadwrangler/rules"

export const MAX_TOKENS = 5
const TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,100}\]$/

type Stored = { id: string; salt: string; tokens: string[]; names: Record<string, string> }

const NAME_MAX = 40

// One line of plain text: it is shown as a notification's title.
function clean(name: unknown): string {
  if (typeof name !== "string") return ""
  return name
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, " ")
    .trim()
    .slice(0, NAME_MAX)
}

export class PushTokens {
  private readonly path: string
  private state: Stored

  constructor(root: string) {
    this.path = join(root, "push.json")
    this.state = this.read()
  }

  private read(): Stored {
    let value: Partial<Stored> = {}
    try {
      value = JSON.parse(readFileSync(this.path, "utf8"))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.error(`threadwrangler: ignoring unreadable push.json: ${(error as Error).message}`)
      }
    }
    const tokens = (Array.isArray(value.tokens) ? value.tokens : [])
      .filter((t) => typeof t === "string" && TOKEN.test(t))
      .slice(-MAX_TOKENS)
    const names = tokens.flatMap((t) => {
      const name = clean(value.names?.[t])
      return name ? [[t, name]] : []
    })
    return {
      id: typeof value.id === "string" ? value.id : randomBytes(12).toString("hex"),
      salt: typeof value.salt === "string" ? value.salt : randomBytes(16).toString("hex"),
      tokens,
      names: Object.fromEntries(names),
    }
  }

  // This server's own id, the same at every address it is reached at. Kept from the first asking.
  id(): string {
    this.write()
    return this.state.id
  }

  name(token: string): string | undefined {
    return this.state.names[token]
  }

  private write(): void {
    const temp = `${this.path}.tmp`
    writeFileSync(temp, JSON.stringify(this.state), { mode: 0o600 })
    renameSync(temp, this.path)
  }

  list(): string[] {
    return [...this.state.tokens]
  }

  add(token: unknown, name?: unknown): void {
    const checked = check(token)
    const others = this.state.tokens.filter((t) => t !== checked)
    this.state.tokens = [...others, checked].slice(-MAX_TOKENS)
    const given = clean(name)
    if (given) this.state.names[checked] = given
    else delete this.state.names[checked]
    this.forgetNames()
    this.write()
  }

  private forgetNames(): void {
    for (const t of Object.keys(this.state.names)) {
      if (!this.state.tokens.includes(t)) delete this.state.names[t]
    }
  }

  remove(token: unknown): void {
    const checked = check(token)
    if (!this.state.tokens.includes(checked)) return
    this.state.tokens = this.state.tokens.filter((t) => t !== checked)
    this.forgetNames()
    this.write()
  }

  // What a push names instead of the thread: an id is a slug of the title.
  ref(thread: string): string {
    return createHmac("sha256", this.state.salt).update(thread).digest("hex").slice(0, 24)
  }
}

function check(token: unknown): string {
  if (typeof token !== "string" || !TOKEN.test(token)) throw new HubError("not an Expo push token")
  return token
}
