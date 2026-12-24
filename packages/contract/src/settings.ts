// The settings the hub keeps for every device, as they cross the wire.

// Days count from Monday (0) to Sunday (6); times are minutes after midnight, local to `zone`.
// A window that ends at or before its start ends the next day.
export type QuietWindow = { days: number[]; from: number; to: number }

export type QuietRules = {
  quietDays: number[]
  windows: QuietWindow[]
  // An IANA time zone, one for all devices.
  zone: string
  // Instants (ISO): a pause lasts until `pauseUntil`; "Notify me anyway" skips the schedule until
  // `skipUntil`.
  pauseUntil: string | null
  skipUntil: string | null
}

export type AfterQuiet = "summary" | "nothing"
export type ZoneMode = "auto" | "fixed"

export type Settings = QuietRules & {
  zoneMode: ZoneMode
  after: AfterQuiet
  notify: { needs: boolean; finished: boolean }
  nudgeMinutes: number
  undoSeconds: number
  // Tidying, each 0 or false for off: archive a finished one the user read and left; archive a
  // finished one never read after this many days; nudge a quiet agent after this many hours;
  // archive it this many days after the last nudge.
  tidyRead: boolean
  tidyUnreadDays: number
  tidyNudgeHours: number
  tidySilentDays: number
  // Language codes the speaker uses; empty lets the speech service detect them.
  languages: string[]
  model: string
}

// Where the key in use comes from. The key itself is never sent.
export type VoiceKeyState = {
  source: "saved" | "server" | "none"
  changedAt: string | null
}

export type SettingsResponse = {
  settings: Settings
  voiceKey: VoiceKeyState
  defaultModel: string
  // Phones registered for notifications.
  devices: number
  // Notifications waiting for quiet to end.
  held: number
}

// Every field is optional; only the ones sent change.
export type SettingsPatch = Partial<
  Pick<
    Settings,
    | "quietDays"
    | "windows"
    | "after"
    | "zoneMode"
    | "nudgeMinutes"
    | "undoSeconds"
    | "tidyRead"
    | "tidyUnreadDays"
    | "tidyNudgeHours"
    | "tidySilentDays"
    | "languages"
    | "model"
  >
> & {
  notify?: Partial<Settings["notify"]>
  // The zone of the device asking; taken only while the zone follows devices.
  deviceZone?: string
  // An ISO instant, or null to resume.
  pauseUntil?: string | null
  // True skips the current quiet time; false goes quiet again.
  skip?: boolean
}
