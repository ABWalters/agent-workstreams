// What every runtime the core runs in provides (browser, React Native, bun). Core's tsconfig loads
// no platform lib, so anything else (document, window, localStorage, fetch) fails to typecheck:
// it comes in through a port (ports.ts).
declare function setTimeout(run: () => void, ms?: number): unknown
declare function clearTimeout(timer: unknown): void
declare function setInterval(run: () => void, ms?: number): unknown
declare function clearInterval(timer: unknown): void
declare function queueMicrotask(run: () => void): void
declare const crypto: { getRandomValues<T extends Uint8Array>(array: T): T }
declare class URLSearchParams {
  constructor(init?: string)
  get(name: string): string | null
  set(name: string, value: string): void
  delete(name: string): void
  toString(): string
}
declare interface AbortSignal {
  readonly aborted: boolean
  addEventListener(type: "abort", listener: () => void, options?: { once: boolean }): void
}
declare class AbortController {
  readonly signal: AbortSignal
  abort(): void
}
