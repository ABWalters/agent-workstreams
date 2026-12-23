// The phones that asked for a push, in push.json in the data root. The hub has no sign-in, so
// anyone who can reach it can register: the list is small, strictly checked, and the oldest entry
// makes way for a new one (a real phone registers again the next time its app opens). The salt
// makes the workstream reference in a push impossible to guess from a title.
import { createHmac, randomBytes } from "node:crypto"
import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { HubError } from "@status-hub/rules"

export const MAX_TOKENS = 5
const TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,100}\]$/

type Stored = { salt: string; tokens: string[] }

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
        console.error(`status-hub: ignoring unreadable push.json: ${(error as Error).message}`)
      }
    }
    const tokens = Array.isArray(value.tokens) ? value.tokens : []
    return {
      salt: typeof value.salt === "string" ? value.salt : randomBytes(16).toString("hex"),
      tokens: tokens.filter((t) => typeof t === "string" && TOKEN.test(t)).slice(-MAX_TOKENS),
    }
  }

  private write(): void {
    const temp = `${this.path}.tmp`
    writeFileSync(temp, JSON.stringify(this.state), { mode: 0o600 })
    renameSync(temp, this.path)
  }

  list(): string[] {
    return [...this.state.tokens]
  }

  add(token: unknown): void {
    const checked = check(token)
    const others = this.state.tokens.filter((t) => t !== checked)
    this.state.tokens = [...others, checked].slice(-MAX_TOKENS)
    this.write()
  }

  remove(token: unknown): void {
    const checked = check(token)
    if (!this.state.tokens.includes(checked)) return
    this.state.tokens = this.state.tokens.filter((t) => t !== checked)
    this.write()
  }

  // What a push names instead of the workstream: an id is a slug of the title.
  ref(workstream: string): string {
    return createHmac("sha256", this.state.salt).update(workstream).digest("hex").slice(0, 24)
  }
}

function check(token: unknown): string {
  if (typeof token !== "string" || !TOKEN.test(token)) throw new HubError("not an Expo push token")
  return token
}
