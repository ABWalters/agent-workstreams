// The side panel's controller as any client drives it: a fake hub behind the real transport.
import { describe, expect, test } from "bun:test"
import { createHttpTransport, createPanel, type Ports } from "@status-hub/core"

function client(asked: string) {
  const hub = { status: "online", down: false }
  let change: ((event: { data: string }) => void) | undefined
  const ports = {
    transport: createHttpTransport(async (url) => {
      if (hub.down) throw new Error("offline")
      const known = url === "/api/sessions/ses_sub"
      const body = { id: "ses_a", status: hub.status }
      return { ok: known, status: known ? 200 : 404, json: async () => body }
    }),
    network: {
      openStream: () => ({
        addEventListener: (_: string, run: (event: { data: string }) => void) => {
          change = run
        },
        close: () => {},
        readyState: 1,
        onerror: null,
        onopen: null,
      }),
      onOnline: () => () => {},
    },
    focus: { isFocused: () => true, onFocus: () => () => {} },
  } as unknown as Ports
  const panel = createPanel(ports, asked)
  const settled = () => new Promise((r) => setTimeout(r, 5))
  const write = async () => {
    change?.({ data: JSON.stringify({ workstream: "maps", home: true }) })
    await settled()
  }
  return { hub, panel, settled, write }
}

describe("the panel controller", () => {
  test("shows the main chat of the session asked for, and notices when it ends", async () => {
    const { hub, panel, settled, write } = client("ses_sub")
    const stop = panel.start()
    await settled()
    expect(panel.getSnapshot()).toMatchObject({ status: "found", session: { id: "ses_a" } })
    hub.status = "gone"
    await write()
    expect(panel.getSnapshot()).toMatchObject({ session: { status: "gone" } })
    // A failed re-read keeps what was read.
    hub.down = true
    await write()
    expect(panel.getSnapshot()).toMatchObject({ status: "found" })
    stop()
  })

  test("an unknown session, no session and an unreachable hub are told apart", async () => {
    const unknown = client("ses_nope")
    await unknown.panel.refresh()
    expect(unknown.panel.getSnapshot().status).toBe("unknown")
    const none = client("")
    await none.panel.refresh()
    expect(none.panel.getSnapshot().status).toBe("unknown")
    const offline = client("ses_sub")
    offline.hub.down = true
    await offline.panel.refresh()
    expect(offline.panel.getSnapshot().status).toBe("offline")
  })
})
