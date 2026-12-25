// Voice dictation: the viewer posts a short recording as JSON (base64), the hub turns it into text
// with OpenAI's speech-to-text and returns the text. The key stays on the server: it is never sent to
// a client and never logged. No audio is stored.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { HubError } from "@threadwrangler/rules"

export const MAX_SECONDS = 300
export const MAX_BYTES = 4 * 1024 * 1024
// About 90 minutes of audio a day, counted in memory (a restart resets it).
export const DAILY_SECONDS = 90 * 60
// The most a request body may hold: the audio as base64 plus a little JSON.
export const MAX_BODY_BYTES = Math.ceil((MAX_BYTES * 4) / 3) + 4096

// Formats the browsers record in (Chrome and Firefox: webm or ogg; Safari: mp4 with AAC) and the
// ones OpenAI accepts. The value is the file extension sent with the upload.
const FORMATS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "mp4",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
}

export type Transcriber = (
  audio: Uint8Array<ArrayBuffer>,
  mime: string,
  extension: string,
) => Promise<string>

export type VoiceConfig = {
  key: string | null
  model: string
  baseUrl: string
  // Language codes the speaker is expected to use; empty lets the service detect them.
  languages?: string[]
}

const DEFAULT_MODEL = "gpt-transcribe"
const DEFAULT_BASE = "https://api.openai.com/v1"

// The key comes from THREADWRANGLER_OPENAI_API_KEY, then OPENAI_API_KEY, then the config file
// (THREADWRANGLER_CONFIG, or config.json in the data root) as { "openaiApiKey": "…" }.
export function loadVoiceConfig(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
  read: (path: string) => string = (path) => readFileSync(path, "utf8"),
): VoiceConfig {
  let file: Record<string, unknown> = {}
  try {
    file = JSON.parse(read(env.THREADWRANGLER_CONFIG ?? join(root, "config.json")))
  } catch {
    // No config file, or not JSON: the environment alone decides.
  }
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null)
  return {
    key:
      text(env.THREADWRANGLER_OPENAI_API_KEY) ??
      text(env.OPENAI_API_KEY) ??
      text(file.openaiApiKey),
    model: text(env.THREADWRANGLER_TRANSCRIBE_MODEL) ?? text(file.transcribeModel) ?? DEFAULT_MODEL,
    baseUrl: (text(env.THREADWRANGLER_OPENAI_BASE_URL) ?? DEFAULT_BASE).replace(/\/+$/, ""),
    languages: (
      text(env.THREADWRANGLER_TRANSCRIBE_LANGUAGES) ??
      text(file.transcribeLanguages) ??
      ""
    )
      .split(",")
      .map((code) => code.trim())
      .filter(Boolean),
  }
}

// The OpenAI call.
export function openAiTranscriber(config: VoiceConfig, fetcher: typeof fetch = fetch): Transcriber {
  return async (audio, mime, extension) => {
    const form = new FormData()
    form.set("model", config.model)
    form.set("file", new Blob([audio], { type: mime }), `recording.${extension}`)
    for (const code of config.languages ?? []) form.append("languages[]", code)
    const res = await fetcher(`${config.baseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${config.key}` },
      body: form,
      signal: AbortSignal.timeout(90_000),
    })
    if (!res.ok) throw new Error(`the speech service answered HTTP ${res.status}`)
    const data = (await res.json()) as { text?: unknown }
    if (typeof data.text !== "string") throw new Error("the speech service sent no text")
    return data.text
  }
}

export class Voice {
  private busy = false
  private day = ""
  private spent = 0

  // `source` is asked at each recording, so a changed key or model works at once.
  constructor(
    private readonly source: () => Transcriber | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async handle(body: Record<string, unknown>): Promise<{ text: string }> {
    const transcribe = this.source()
    if (!transcribe) {
      throw new HubError(
        "Voice dictation is not set up: the server has no OpenAI key. Use the keyboard's dictation key instead.",
        503,
      )
    }
    const { audio, mime, extension, seconds } = check(body)
    if (this.busy)
      throw new HubError("Another recording is being turned into text; try again.", 429)
    const cost = Math.max(seconds, Math.ceil((audio.byteLength * 8) / 128_000))
    this.rollDay()
    if (this.spent + cost > DAILY_SECONDS) {
      throw new HubError(
        "Today's voice budget (about 90 minutes) is used up. Use the keyboard's dictation key.",
        429,
      )
    }
    this.busy = true
    this.spent += cost
    try {
      const text = (await transcribe(audio, mime, extension)).trim()
      return { text }
    } catch (error) {
      this.spent -= cost
      console.error(`threadwrangler: transcription failed: ${(error as Error).message}`)
      throw new HubError("The speech service could not turn this into text. Try again.", 502)
    } finally {
      this.busy = false
    }
  }

  private rollDay(): void {
    const today = this.now().toISOString().slice(0, 10)
    if (today !== this.day) {
      this.day = today
      this.spent = 0
    }
  }
}

function check(body: Record<string, unknown>) {
  const mime = String(body.mime ?? "")
    .split(";")[0]
    ?.trim()
    .toLowerCase()
  const extension = mime ? FORMATS[mime] : undefined
  if (!mime || !extension) {
    throw new HubError(
      `Audio of type "${mime}" is not supported; use ${Object.keys(FORMATS).join(", ")}.`,
    )
  }
  const seconds = body.seconds
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    throw new HubError("seconds must be the length of the recording")
  }
  if (seconds > MAX_SECONDS + 2) {
    throw new HubError(`A recording is at most ${MAX_SECONDS / 60} minutes.`, 413)
  }
  if (typeof body.audio !== "string" || !body.audio) throw new HubError("audio must be base64 text")
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body.audio)) throw new HubError("audio is not valid base64")
  if (Math.floor((body.audio.length * 3) / 4) > MAX_BYTES + 3) {
    throw new HubError("The recording is larger than 4 MB.", 413)
  }
  const audio = Buffer.from(body.audio, "base64")
  if (audio.byteLength === 0) throw new HubError("The recording is empty.")
  if (audio.byteLength > MAX_BYTES) throw new HubError("The recording is larger than 4 MB.", 413)
  return {
    audio: new Uint8Array(audio) as Uint8Array<ArrayBuffer>,
    mime,
    extension,
    seconds: Math.min(seconds, MAX_SECONDS),
  }
}
