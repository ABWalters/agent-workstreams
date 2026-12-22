// What a client gives the core: the only ways it reaches its platform.
import type { TransportPort } from "./transport.ts"

// Synchronous key-value storage. An app backs it with a synchronous store, or a cache it has loaded.
export type StoragePort = {
  get(key: string): string | null
  set(key: string, value: string): void
}

export type StreamLike = {
  readyState: number
  onopen: ((event: never) => void) | null
  onerror: ((event: never) => void) | null
  addEventListener(type: string, listener: (event: { data: string }) => void): void
  close(): void
}

export type NetworkPort = {
  // Absent where the platform has no server-sent events.
  openStream?: (path: string) => StreamLike
  onOnline(listener: () => void): () => void
}

export type FocusPort = {
  isFocused(): boolean
  // The user is back: the page or app is shown again.
  onFocus(listener: () => void): () => void
}

export type Ports = {
  storage: StoragePort
  transport: TransportPort
  network: NetworkPort
  focus: FocusPort
}
