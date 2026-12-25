// The Settings screen's state and commands, shared by the app and the web. The hub owns the
// values; a copy is kept on the device so the screen shows at once and can be read offline.
import type { SettingsPatch, SettingsResponse } from "@threadwrangler/contract"
import { connectLive } from "./live.ts"
import type { Notices } from "./notices.ts"
import type { Ports } from "./ports.ts"
import { zoneName } from "./quiet-words.ts"
import { createStore } from "./store.ts"
import { ApiError } from "./transport.ts"

export const LANGUAGES: [string, string][] = [
  ["en", "English"],
  ["de", "German"],
  ["fr", "French"],
  ["es", "Spanish"],
  ["it", "Italian"],
  ["nl", "Dutch"],
]
export const NUDGE_CHOICES = [15, 30, 60, 120]
export const UNDO_CHOICES = [5, 10, 30]

export const sayLanguages = (codes: string[]) =>
  codes.length === 0
    ? "Detected"
    : codes.map((c) => LANGUAGES.find(([code]) => code === c)?.[1] ?? c).join(", ")

export type SettingsState = {
  data: SettingsResponse | null
  // When the hub last gave or took them.
  readAt: number | null
  // "old": the hub is from before Settings.
  status: "loading" | "ok" | "offline" | "old"
}

const CACHE = "settings"
const ZONE = "zone-reported"
const NOT_SAVED = "Not saved. The server did not answer."

// What can be shown before the hub answers; the rest waits for its answer.
function applied(data: SettingsResponse, patch: SettingsPatch): SettingsResponse {
  const { deviceZone: _, skip: __, notify, ...plain } = patch
  const settings = { ...data.settings, ...plain }
  if (notify) settings.notify = { ...settings.notify, ...notify }
  return { ...data, settings }
}

export function createSettings(ports: Ports, notices: Notices, now: () => number = Date.now) {
  const kept = (): Pick<SettingsState, "data" | "readAt"> => {
    try {
      const { data, readAt } = JSON.parse(ports.storage.get(CACHE) ?? "{}")
      return { data: data ?? null, readAt: readAt ?? null }
    } catch {
      return { data: null, readAt: null }
    }
  }
  const initial = kept()
  const store = createStore<SettingsState>({ ...initial, status: "loading" })
  // What the hub last said, and the changes it has not answered yet. Shown is one over the other,
  // so an answer to an earlier change never drops a later one.
  let confirmed = initial.data
  const pending: SettingsPatch[] = []
  const shown = (data: SettingsResponse) => pending.reduce(applied, data)
  // Writes go one at a time, so an older answer never replaces a newer choice.
  let queue: Promise<unknown> = Promise.resolve()

  const take = (data: SettingsResponse) => {
    const readAt = now()
    confirmed = data
    ports.storage.set(CACHE, JSON.stringify({ data, readAt }))
    store.set({ data: shown(data), readAt, status: "ok" })
  }

  const load = async () => {
    try {
      take(await ports.transport.getSettings())
    } catch (error) {
      const old = error instanceof ApiError && error.status === 404
      store.set({ ...store.getSnapshot(), status: old ? "old" : "offline" })
    }
  }

  // Runs one write. Returns null, or why it failed in words to show.
  const write = (send: () => Promise<SettingsResponse>): Promise<string | null> => {
    const result = queue.then(async () => {
      try {
        take(await send())
        return null
      } catch (error) {
        return error instanceof ApiError ? error.message : NOT_SAVED
      }
    })
    queue = result
    return result
  }

  const save = async (patch: SettingsPatch): Promise<boolean> => {
    pending.push(patch)
    const before = store.getSnapshot()
    if (before.data) store.set({ ...before, data: applied(before.data, patch) })
    const failed = await write(async () => {
      try {
        return await ports.transport.patchSettings(patch)
      } finally {
        pending.splice(pending.indexOf(patch), 1)
      }
    })
    if (!failed) return true
    notices.notify({ text: failed })
    if (confirmed) store.set({ ...store.getSnapshot(), data: shown(confirmed) })
    await load()
    return false
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    load,
    save,
    // Reads, and reads again when another device changes something. Returns the disconnect.
    connect(): () => void {
      void load()
      return connectLive(
        {
          change: (change) => {
            if (change.settings) void load()
          },
          resync: () => void load(),
        },
        ports,
      )
    },
    // Tells the hub this device's zone, only when it has changed since it last did: a device left
    // at home does not pull the zone back.
    async followZone(zone: string): Promise<void> {
      const reported = ports.storage.get(ZONE)
      if (reported === zone) return
      const failed = await write(() => ports.transport.patchSettings({ deviceZone: zone }))
      if (failed) return
      ports.storage.set(ZONE, zone)
      const settings = store.getSnapshot().data?.settings
      const quiet = settings && (settings.windows.length > 0 || settings.quietDays.length > 0)
      if (reported && quiet && settings.zone === zone) {
        notices.notify({ text: `Quiet hours now follow ${zoneName(zone)} time.` })
      }
    },
    // A write another screen keeps track of: no notice, false when it was not taken.
    put: async (patch: SettingsPatch) => !(await write(() => ports.transport.patchSettings(patch))),
    saveKey: (key: string) => write(() => ports.transport.saveVoiceKey(key)),
    removeKey: () => write(() => ports.transport.removeVoiceKey()),
    testKey: () => write(() => ports.transport.testVoiceKey()),
    async testPush(token: string): Promise<string | null> {
      try {
        await ports.transport.testPush(token)
        return null
      } catch (error) {
        return error instanceof ApiError ? error.message : "The server did not answer."
      }
    },
  }
}

export type SettingsController = ReturnType<typeof createSettings>
