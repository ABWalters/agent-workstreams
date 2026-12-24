// The OpenAI key saved from Settings, in its own file only this user can read. It goes one way:
// in. No route sends it back, and no message or log line holds it.
import { rmSync } from "node:fs"
import { join } from "node:path"
import type { VoiceKeyState } from "@threadwrangler/contract"
import { HubError } from "@threadwrangler/rules"
import { openAiTranscriber, type Transcriber, type VoiceConfig } from "../http/voice.ts"
import { readJsonFile, writeJsonFile } from "./file.ts"

type Stored = { key: string; changedAt: string }

// Printable and without spaces: anything else could not be a header, and a header error would
// quote it.
const KEY = /^[\x21-\x7e]{8,300}$/

export class VoiceKey {
  private readonly path: string
  private saved: Partial<Stored>

  constructor(
    root: string,
    // What the server was started with: its key is the fallback.
    private readonly server: VoiceConfig,
    private readonly chosen: () => { model?: string; languages?: string[] },
    private readonly fetcher: typeof fetch = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.path = join(root, "voice-key.json")
    this.saved = readJsonFile<Stored>(this.path)
  }

  private config(key = this.saved.key ?? this.server.key): VoiceConfig {
    const { model = this.server.model, languages = this.server.languages } = this.chosen()
    return { ...this.server, key: key ?? null, model, languages }
  }

  transcriber(): Transcriber | null {
    const config = this.config()
    return config.key ? openAiTranscriber(config, this.fetcher) : null
  }

  state(): VoiceKeyState {
    if (this.saved.key) return { source: "saved", changedAt: this.saved.changedAt ?? null }
    return { source: this.server.key ? "server" : "none", changedAt: null }
  }

  // Sends a very short silent clip. Throws what may be shown to the user.
  async test(key?: string): Promise<void> {
    const config = this.config(key)
    if (!config.key) throw new HubError("There is no key to test.", 404)
    try {
      await openAiTranscriber(config, this.fetcher)(silence(), "audio/wav", "wav")
    } catch (error) {
      const refused = /HTTP 40[13]$/.test((error as Error).message)
      throw new HubError(
        refused ? "OpenAI refused this key." : "OpenAI could not be reached with this key.",
        refused ? 422 : 502,
      )
    }
  }

  // Saved only if it works.
  async save(key: unknown): Promise<void> {
    const value = typeof key === "string" ? key.trim() : ""
    if (!KEY.test(value)) throw new HubError("That is not an OpenAI key.", 422)
    await this.test(value)
    const saved = { key: value, changedAt: this.now().toISOString() }
    writeJsonFile(this.path, saved)
    this.saved = saved
  }

  remove(): void {
    rmSync(this.path, { force: true })
    this.saved = {}
  }
}

// Half a second of silence as 16 kHz mono PCM.
function silence(): Uint8Array<ArrayBuffer> {
  const samples = 8000
  const wav = Buffer.alloc(44 + samples * 2)
  wav.write("RIFF", 0)
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write("WAVEfmt ", 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(16_000, 24)
  wav.writeUInt32LE(32_000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write("data", 36)
  wav.writeUInt32LE(samples * 2, 40)
  return new Uint8Array(wav)
}
