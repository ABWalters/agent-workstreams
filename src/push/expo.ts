// The Expo push service. Nothing about the work goes into a message: it passes through Expo and
// Apple. One request per token, so a token from another project cannot fail the others.
const BASE = "https://exp.host/--/api/v2/push"

export type PushMessage = {
  to: string
  title: string
  body: string
  data: { ref: string; server: string }
}

// `gone` means the token no longer reaches a device. `ticket` is checked later for a receipt.
export type Outcome = { gone: boolean; ticket?: string }

export type PushProvider = {
  send(message: PushMessage): Promise<Outcome>
  // The ticket ids whose receipt says the device is gone, and those that have a receipt at all.
  receipts(tickets: string[]): Promise<{ done: string[]; gone: string[] }>
}

type Ticket = { status?: string; id?: string; details?: { error?: string } }

const isGone = (t: Ticket) => t.status === "error" && t.details?.error === "DeviceNotRegistered"

export function expoProvider(fetcher: typeof fetch = fetch): PushProvider {
  const post = async (path: string, body: unknown) => {
    const res = await fetcher(`${BASE}/${path}`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`the push service answered HTTP ${res.status}`)
    return ((await res.json()) as { data?: unknown }).data
  }
  return {
    async send(message) {
      const data = await post("send", [{ ...message, sound: "default" }])
      const ticket = ((Array.isArray(data) ? data[0] : data) ?? {}) as Ticket
      if (ticket.status === "ok") return { gone: false, ticket: ticket.id }
      if (isGone(ticket)) return { gone: true }
      throw new Error(`the push service refused it: ${ticket.details?.error ?? "unknown error"}`)
    },
    async receipts(tickets) {
      const data = (await post("getReceipts", { ids: tickets })) as Record<string, Ticket>
      const done = tickets.filter((id) => data?.[id])
      return { done, gone: done.filter((id) => isGone(data[id] as Ticket)) }
    },
  }
}
