// The shared Settings controller: a failed write goes back, and the zone is told only on change.
import { describe, expect, test } from "bun:test"
import type { SettingsPatch, SettingsResponse } from "@threadwrangler/contract"
import { createNotices, createSettings, type Ports } from "@threadwrangler/core"

const data = {
  settings: {
    after: "summary",
    notify: { needs: true, finished: false },
    windows: [],
    quietDays: [],
  },
} as unknown as SettingsResponse

function fixture() {
  const kept = new Map<string, string>()
  const patches: SettingsPatch[] = []
  let up = true
  const ports = {
    storage: {
      get: (k: string) => kept.get(k) ?? null,
      set: (k: string, v: string) => kept.set(k, v),
    },
    transport: {
      getSettings: async () => {
        if (!up) throw new Error("no hub")
        return data
      },
      patchSettings: async (patch: SettingsPatch) => {
        if (!up) throw new Error("no hub")
        patches.push(patch)
        return data
      },
    },
    network: {},
    focus: {},
  } as unknown as Ports
  const notices = createNotices()
  const down = () => {
    up = false
  }
  return { ports, notices, patches, down, settings: createSettings(ports, notices) }
}

describe("the settings controller", () => {
  test("a change that cannot be saved goes back and says so", async () => {
    const f = fixture()
    await f.settings.load()
    f.down()
    expect(await f.settings.save({ after: "nothing" })).toBe(false)
    const state = f.settings.getSnapshot()
    expect(state.status).toBe("offline")
    expect(state.data?.settings.after).toBe("summary")
    expect(f.notices.getSnapshot()[0]?.text).toBe("Not saved. The server did not answer.")
  })

  test("an answer to an earlier change keeps a later one that is still waiting", async () => {
    const f = fixture()
    await f.settings.load()
    const first = f.settings.save({ quietDays: [0] })
    const second = f.settings.save({ quietDays: [0, 1] })
    await first
    expect(f.settings.getSnapshot().data?.settings.quietDays).toEqual([0, 1])
    await second
  })

  test("the device's zone is sent only when it changes", async () => {
    const f = fixture()
    await f.settings.followZone("Europe/London")
    await f.settings.followZone("Europe/London")
    await f.settings.followZone("Asia/Tokyo")
    expect(f.patches).toEqual([{ deviceZone: "Europe/London" }, { deviceZone: "Asia/Tokyo" }])
  })
})
