// What the user chose in Settings, in settings.json in the data root. Only chosen values are
// stored, so what the server was started with stays the fallback for the rest.
import { join } from "node:path"
import type { Settings } from "@threadwrangler/contract"
import { quietState, TIDY_DEFAULTS } from "@threadwrangler/core"
import { HubError } from "@threadwrangler/rules"
import { readJsonFile, writeJsonFile } from "./file.ts"
import { check } from "./validate.ts"

export type Defaults = Pick<
  Settings,
  "zone" | "nudgeMinutes" | "undoSeconds" | "languages" | "model"
>

export class SettingsStore {
  private readonly path: string
  private stored: Partial<Settings>
  private readonly listeners = new Set<() => void>()

  constructor(
    root: string,
    private readonly defaults: Defaults,
    private readonly now: () => number = Date.now,
  ) {
    this.path = join(root, "settings.json")
    this.stored = readJsonFile<Settings>(this.path)
  }

  // Only what the user set, for code that has its own fallback.
  chosen(): Partial<Settings> {
    return this.stored
  }

  get(): Settings {
    const { notify, ...rest } = this.stored
    return {
      quietDays: [],
      windows: [],
      pauseUntil: null,
      skipUntil: null,
      zoneMode: "auto",
      after: "summary",
      ...TIDY_DEFAULTS,
      ...this.defaults,
      ...rest,
      notify: { needs: false, finished: false, ...notify },
    }
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  patch(input: Record<string, unknown>): Settings {
    const { deviceZone, skip, notify, pauseUntil, ...plain } = check(input, this.now())
    const current = this.get()
    const next: Partial<Settings> = { ...this.stored, ...(plain as Partial<Settings>) }
    if (notify) next.notify = { ...current.notify, ...notify }
    if (deviceZone && (next.zoneMode ?? "auto") === "auto") next.zone = deviceZone
    // A fixed zone stays what it was when it was fixed.
    if (plain.zoneMode === "fixed") next.zone = current.zone
    if (pauseUntil !== undefined) {
      next.pauseUntil = pauseUntil
      if (pauseUntil) next.skipUntil = null
    }
    if (skip === false) next.skipUntil = null
    if (skip === true) {
      const state = quietState(current, this.now())
      if (!state.quiet || state.paused || state.until === null) {
        throw new HubError("there is no quiet time to skip", 409)
      }
      next.skipUntil = new Date(state.until).toISOString()
    }
    writeJsonFile(this.path, next)
    this.stored = next
    for (const listener of this.listeners) listener()
    return this.get()
  }
}
