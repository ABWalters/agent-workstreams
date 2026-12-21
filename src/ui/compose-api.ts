// The viewer's calls for "start a workstream" and dictation. Same origin, JSON only.
import type { KnownSession, SessionsResponse } from "../shared/types.ts"

export type { KnownSession, SessionsResponse }

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function call(
  path: string,
  method: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const res = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(signal ? { signal } : {}),
  })
  if (res.ok) return res
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  throw new ApiError(data.error ?? `HTTP ${res.status}`, res.status)
}

export async function getSessions(): Promise<SessionsResponse> {
  return (await (await call("/api/sessions", "GET")).json()) as SessionsResponse
}

export async function postRequest(input: {
  to: string
  text: string
  images?: string[]
}): Promise<{ request: string }> {
  return (await (await call("/api/requests", "POST", input)).json()) as { request: string }
}

export async function undoRequest(id: string): Promise<void> {
  await call(`/api/requests/${encodeURIComponent(id)}`, "DELETE")
}

export async function retryRequest(id: string, to?: string): Promise<void> {
  await call(`/api/requests/${encodeURIComponent(id)}/retry`, "POST", to ? { to } : {})
}

export type Clip = { blob: Blob; seconds: number; mime: string }

// base64 of the recording, built in slices so a long clip does not overflow the call stack.
export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(text)
}

// Turns a recording into text on the hub. A network failure throws a TypeError (fetch's own); a
// refusal throws ApiError with the hub's message.
export async function transcribe(clip: Clip, signal?: AbortSignal): Promise<string> {
  const audio = await toBase64(clip.blob)
  const res = await call(
    "/api/transcribe",
    "POST",
    { audio, mime: clip.mime, seconds: Math.max(1, Math.round(clip.seconds)) },
    signal,
  )
  return ((await res.json()) as { text: string }).text
}
