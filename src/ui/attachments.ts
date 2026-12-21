// Pictures attached to a message: picked or pasted, shrunk and re-encoded in the browser, uploaded
// to the hub as assets, and kept in the draft by name. The hub stores only what passes its own byte
// checks (hub/assets.ts); these checks are for a clear message before any upload.
import { createEffect, createSignal, onCleanup } from "solid-js"
import { MAX_IMAGE_BYTES, MAX_IMAGES } from "../shared/images.ts"
import { toBase64 } from "./compose-api.ts"

// The longest side after shrinking, and the JPEG quality. A phone photo is 4000 px and 4 MB; this is
// about 300 KB and still reads as text in a screenshot.
export const MAX_SIDE = 1600
const QUALITY = 0.85
// A file this big is refused before the browser tries to decode it.
const MAX_PICK_BYTES = 30 * 1024 * 1024
const FORMATS = /^image\/(jpeg|png|webp|gif|heic|heif|avif|bmp)$/

// The size an image is drawn at: the same shape, with its longest side at most `max`.
export function fitWithin(width: number, height: number, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

// Why a picked file cannot be attached, or null. `have` is how many images are already on the draft.
export function checkPick(file: { type: string; size: number; name?: string }, have: number) {
  const name = file.name || "That file"
  if (have >= MAX_IMAGES) return `You can attach up to ${MAX_IMAGES} images.`
  if (!FORMATS.test(file.type)) return `${name} is not a photo or picture.`
  if (file.size > MAX_PICK_BYTES) return `${name} is over ${MAX_PICK_BYTES / 1024 / 1024} MB.`
  return null
}

// The scaled JPEG of a picture. A transparent background becomes white.
export async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  try {
    const size = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement("canvas")
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("no canvas")
    context.fillStyle = "white"
    context.fillRect(0, 0, size.width, size.height)
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    return await new Promise<Blob>((done, fail) =>
      canvas.toBlob(
        (blob) => (blob ? done(blob) : fail(new Error("no JPEG"))),
        "image/jpeg",
        QUALITY,
      ),
    )
  } finally {
    bitmap.close()
  }
}

// Where an uploaded picture is served: a workstream's assets, or the uploads of a new request.
export function assetUrl(scope: string | null, name: string): string {
  return scope === null
    ? `/api/uploads/${encodeURIComponent(name)}`
    : `/api/workstreams/${encodeURIComponent(scope)}/assets/${encodeURIComponent(name)}`
}

// Uploads one JPEG; resolves to its asset name. A dropped network throws the TypeError of fetch.
export async function uploadImage(scope: string | null, blob: Blob): Promise<string> {
  const res = await fetch(
    scope === null ? "/api/uploads" : `/api/w/${encodeURIComponent(scope)}/assets`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "photo.jpg", base64: await toBase64(blob) }),
    },
  )
  const data = (await res.json().catch(() => ({}))) as { asset?: string; error?: string }
  if (!res.ok || !data.asset) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data.asset
}

export type Pending = {
  key: number
  url: string
  state: "uploading" | "failed"
  message: string
  blob: Blob
}

export type AttachEnv = {
  shrink: (file: Blob) => Promise<Blob>
  upload: (scope: string | null, blob: Blob) => Promise<string>
  preview: (blob: Blob) => string
  release: (url: string) => void
}

const REAL: AttachEnv = {
  shrink,
  upload: uploadImage,
  preview: (blob) => URL.createObjectURL(blob),
  release: (url) => URL.revokeObjectURL(url),
}

// The pictures of one composer. `images` and `setImages` are the draft's own list of uploaded names;
// what is still uploading, or failed to (offline), lives here and blocks the send until it is dealt with.
export function createAttachments(options: {
  scope: string | null
  images: () => string[]
  setImages: (names: string[]) => void
  env?: Partial<AttachEnv>
}) {
  const env = (): AttachEnv => ({ ...REAL, ...options.env })
  const [pending, setPending] = createSignal<Pending[]>([])
  const [error, setError] = createSignal<string | null>(null)
  let next = 0

  const patch = (key: number, change: Partial<Pending>) =>
    setPending((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)))

  async function run(key: number) {
    const item = pending().find((p) => p.key === key)
    if (!item) return
    patch(key, { state: "uploading", message: "" })
    try {
      const name = await env().upload(options.scope, item.blob)
      // Removed while it uploaded: the user dropped this picture, so it does not join the draft.
      if (!pending().some((p) => p.key === key)) return
      env().release(item.url)
      setPending((list) => list.filter((p) => p.key !== key))
      if (!options.images().includes(name)) options.setImages([...options.images(), name])
    } catch (e) {
      if (!pending().some((p) => p.key === key)) return
      const offline = e instanceof TypeError
      patch(key, {
        state: "failed",
        message: offline ? "You are offline." : (e as Error).message,
      })
    }
  }

  return {
    pending,
    error,
    // True while any picture is uploading or waiting to be retried: the draft is not ready to send.
    blocked: () => pending().length > 0,
    uploading: () => pending().some((p) => p.state === "uploading"),
    async add(files: Iterable<File>) {
      setError(null)
      for (const file of files) {
        const problem = checkPick(file, options.images().length + pending().length)
        if (problem) {
          setError(problem)
          if (problem.startsWith("You can attach")) break
          continue
        }
        let blob: Blob
        try {
          blob = await env().shrink(file)
        } catch {
          setError(`${file.name || "That file"} could not be read as a picture.`)
          continue
        }
        if (blob.size > MAX_IMAGE_BYTES) {
          setError(
            `${file.name || "That picture"} is still over ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
          )
          continue
        }
        const key = next++
        setPending((list) => [
          ...list,
          { key, url: env().preview(blob), state: "uploading", message: "", blob },
        ])
        void run(key)
      }
    },
    retry: (key: number) => void run(key),
    drop(key: number) {
      const item = pending().find((p) => p.key === key)
      if (item) env().release(item.url)
      setPending((list) => list.filter((p) => p.key !== key))
    },
    remove: (name: string) => options.setImages(options.images().filter((n) => n !== name)),
    clearError: () => setError(null),
  }
}

// Composers of a workstream holding pictures that are not ready. A whole-page Send (the Dock, the
// Asks Review button) reads it, so it cannot post an answer without the picture it is waiting for.
const [holds, setHolds] = createSignal<Record<string, number>>({})

export const uploadsBlocked = (scope: string | null) => scope !== null && (holds()[scope] ?? 0) > 0

// Registers the calling composer in `holds` while `blocked()` is true; releases it on unmount.
export function holdSends(scope: () => string | null, blocked: () => boolean) {
  const bump = (by: number, key: string) =>
    setHolds((all) => ({ ...all, [key]: (all[key] ?? 0) + by }))
  createEffect(() => {
    const key = scope()
    if (key === null || !blocked()) return
    bump(1, key)
    onCleanup(() => bump(-1, key))
  })
}

export type Attachments = ReturnType<typeof createAttachments>
