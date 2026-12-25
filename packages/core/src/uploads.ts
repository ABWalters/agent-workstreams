// Pictures on their way to the hub, for a composer the app draws.
import type { TransportPort } from "./transport.ts"

// `uri` shows the picture until the hub has it.
export type Upload = { key: number; uri: string; base64: string; failed: boolean }
export type UploadState = { uploads: Upload[]; problem: string | null }

const MAX_PICTURES = 4

// One count for all, so an uploader made again never reuses a key.
let next = 0

export function createUploads(options: {
  thread: string
  transport: Pick<TransportPort, "uploadAsset">
  get: () => UploadState
  set: (change: Partial<UploadState>) => void
  images: () => string[]
  setImages: (names: string[]) => void
}) {
  const { get, set } = options
  const patch = (key: number, change: Partial<Upload>) =>
    set({ uploads: get().uploads.map((u) => (u.key === key ? { ...u, ...change } : u)) })
  const forget = (key: number) => set({ uploads: get().uploads.filter((u) => u.key !== key) })
  const waiting = (key: number) => get().uploads.some((u) => u.key === key)

  async function upload(key: number) {
    const item = get().uploads.find((u) => u.key === key)
    if (!item) return
    patch(key, { failed: false })
    set({ problem: null })
    try {
      const name = await options.transport.uploadAsset(options.thread, "photo.jpg", item.base64)
      // Removed while it uploaded.
      if (!waiting(key)) return
      forget(key)
      if (!options.images().includes(name)) options.setImages([...options.images(), name])
    } catch (error) {
      if (!waiting(key)) return
      patch(key, { failed: true })
      set({ problem: (error as Error).message })
    }
  }

  return {
    addPicture(picture: { uri: string; base64: string }) {
      if (options.images().length + get().uploads.length >= MAX_PICTURES) {
        return set({ problem: "You can attach up to 4 images." })
      }
      const key = ++next
      set({ uploads: [...get().uploads, { key, ...picture, failed: false }] })
      void upload(key)
    },
    retryUpload: (key: number) => void upload(key),
    dropUpload(key: number) {
      forget(key)
      set({ problem: null })
    },
    removeImage(name: string) {
      options.setImages(options.images().filter((n) => n !== name))
    },
  }
}
