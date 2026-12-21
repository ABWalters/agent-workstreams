// One long-running process: the viewer, the JSON API and the MCP endpoint at /mcp.
import { createServer } from "node:http"
import { createHandler } from "../http/app.ts"
import { loadVoiceConfig, openAiTranscriber, Voice } from "../http/voice.ts"
import { expoProvider } from "../push/expo.ts"
import { Push } from "../push/push.ts"
import { createHub, loadConfig } from "./create.ts"

const config = loadConfig()
const hub = createHub(config.root, {
  holdMs: config.holdMs,
  leaseMs: config.leaseMs,
  staleMinutes: config.staleMinutes,
  wakeFallback: config.wakeFallback,
})
// Batches still in their hold when the process stopped are sent now, not lost.
await hub.flushHeld()
const push = new Push(config.root, hub, expoProvider())
// The speech key is read once, here. It is never logged or sent to the browser.
const speech = loadVoiceConfig(config.root)
const voice = new Voice(speech.key ? openAiTranscriber(speech) : null)
console.log(`voice dictation: ${speech.key ? `on (${speech.model})` : "off (no OpenAI key)"}`)
const server = createServer(
  createHandler({
    hub,
    viewerDir: config.viewerDir,
    allowed: config.allowed,
    publicUrl: config.publicUrl,
    voice,
    push,
  }),
)

server.listen(config.port, config.host, () => {
  console.log(`status-hub on ${config.publicUrl} (root ${config.root})`)
})
