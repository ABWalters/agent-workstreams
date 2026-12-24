// The HTTP API both ends agree on: the paths, what each takes and returns, and a small typed
// client. Types only plus string building, so this stays free of dependencies.
import type { BatchItem, HomeResponse, Thread, ThreadView } from "./types.ts"

export const ROUTES = {
  home: "/api/home",
  threads: "/api/threads",
  thread: "/api/threads/:id",
  batches: "/api/threads/:thread/batches",
} as const

export type CreateThreadBody = { id: string; title: string }
export type ReplyBatchBody = { id?: string; items: Extract<BatchItem, { kind: "reply" }>[] }
export type BatchReceipt = { batch: string; holdUntil: string }
export type ErrorBody = { error: string }

export type HubApi = {
  "GET /api/home": { params: never; body: never; response: HomeResponse }
  "GET /api/threads/:id": { params: { id: string }; body: never; response: ThreadView }
  "GET /api/threads": { params: never; body: never; response: Thread[] }
  "POST /api/threads": { params: never; body: CreateThreadBody; response: Thread }
  "POST /api/threads/:thread/batches": {
    params: { thread: string }
    body: ReplyBatchBody
    response: BatchReceipt
  }
}

export type HubCall = keyof HubApi

export function pathOf(route: string, params: Record<string, string> = {}): string {
  return route.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(params[name] ?? ""))
}

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

export function hubClient(fetch: Fetch, base = "") {
  return async <K extends HubCall>(
    call: K,
    input: { params?: Record<string, string>; body?: HubApi[K]["body"] } = {},
  ): Promise<HubApi[K]["response"]> => {
    const [method, route] = call.split(" ") as [string, string]
    const response = await fetch(`${base}${pathOf(route, input.params)}`, {
      method,
      headers: { "content-type": "application/json" },
      ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error((data as ErrorBody).error ?? `HTTP ${response.status}`)
    return data as HubApi[K]["response"]
  }
}
