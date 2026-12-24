// One long-running process: the viewer, the JSON API and the MCP endpoint at /mcp.
import { createServer } from "node:http"
import { createHandler } from "../http/app.ts"
import { loadVoiceConfig, Voice } from "../http/voice.ts"
import { expoProvider } from "../push/expo.ts"
import { Push } from "../push/push.ts"
import { SettingsStore } from "../settings/store.ts"
import { VoiceKey } from "../settings/voice-key.ts"
import { toolLog } from "../store/tool-calls.ts"
import { createHub, loadConfig } from "./create.ts"

const config = loadConfig()
const speech = loadVoiceConfig(config.root)
const settings = new SettingsStore(config.root, {
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  nudgeMinutes: config.staleMinutes,
  undoSeconds: Math.round(config.holdMs / 1000),
  languages: speech.languages ?? [],
  model: speech.model,
})
const hub = createHub(config.root, {
  holdMs: config.holdMs,
  // The ring a client draws ends this long before the send goes.
  graceMs: 1000,
  leaseMs: config.leaseMs,
  staleMinutes: config.staleMinutes,
  wakeFallback: config.wakeFallback,
  chosen: () => settings.get(),
})
// Batches still in their hold when the process stopped are sent now, not lost.
await hub.flushHeld()
hub.tidy.start()
const push = new Push(config.root, hub, expoProvider(), Date.now, () => settings.get())
settings.onChange(() => {
  push.tick()
  hub.settingsChanged()
})
push.start()
// The speech key is never logged or sent to a client.
const key = new VoiceKey(config.root, speech, () => settings.chosen())
const voice = new Voice(() => key.transcriber())
console.log(`voice dictation: ${key.state().source === "none" ? "off (no OpenAI key)" : "on"}`)
const server = createServer(
  createHandler({
    hub,
    viewerDir: config.viewerDir,
    allowed: config.allowed,
    publicUrl: config.publicUrl,
    toolLog: toolLog(config.root),
    voice,
    push,
    settings: { store: settings, key, defaultModel: speech.model },
  }),
)

server.listen(config.port, config.host, () => {
  console.log(`threadwrangler on ${config.publicUrl} (root ${config.root})`)
})
