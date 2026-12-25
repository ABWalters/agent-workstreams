import { describe, expect, test } from "bun:test"
import { bootstrapScript, receive, replyScript } from "../src/logic/bridge-host.ts"

const HUB = "https://hub.example.com"
const SECRET = "s".repeat(64)
const haptic = { v: 1, id: "a", type: "haptics.play", payload: { kind: "light" } }
const event = (body: unknown, url = `${HUB}/thread/a`) => ({ data: JSON.stringify(body), url })

describe("native end of the bridge", () => {
  test("accepts a request with this load's secret", () => {
    const got = receive(event({ secret: SECRET, message: haptic }), SECRET, HUB)
    expect(got).toEqual({ kind: "request", request: haptic as never })
  })
  test("ignores a frame without the secret, even on the hub's origin", () => {
    const asset = `${HUB}/api/threads/a/assets/x.html`
    for (const sent of [
      event(haptic),
      event({ secret: "guess", message: haptic }),
      event({ secret: SECRET, message: haptic }, asset),
      event({ secret: SECRET, message: haptic }, "https://evil.test/"),
      event({ secret: SECRET, message: haptic }, "about:srcdoc"),
      { data: "not json", url: HUB },
      { data: "null", url: HUB },
    ]) {
      expect(receive(sent, SECRET, HUB).kind).toBe("ignore")
    }
    expect(receive(event({ secret: SECRET, message: haptic }), null, HUB).kind).toBe("ignore")
  })
  test("answers an unknown request with unsupported", () => {
    for (const type of ["url.open", "secret.read", "toString"]) {
      const got = receive(event({ secret: SECRET, message: { ...haptic, type } }), SECRET, HUB)
      expect(got).toEqual({
        kind: "answer",
        answer: { v: 1, id: "a", type: "unsupported", payload: {} },
      })
    }
  })
})

// The injected script, run against stand-in windows.
function run(origin: string, framed = false) {
  const posted: string[] = []
  const window: Record<string, unknown> = {
    origin,
    ReactNativeWebView: { postMessage: (s: string) => posted.push(s) },
    dispatchEvent: () => {},
  }
  window.top = framed ? {} : window
  new Function("window", bootstrapScript(SECRET, HUB))(window)
  return { host: window.threadwranglerNative as { send(m: unknown): void } | undefined, posted }
}

describe("injected script", () => {
  test("gives the hub's main frame a host that sends the secret", () => {
    const { host, posted } = run(HUB)
    host?.send(haptic)
    expect(JSON.parse(posted[0] as string)).toEqual({ secret: SECRET, message: haptic })
  })
  test("gives nothing to a frame, another site or a sandboxed document", () => {
    expect(run(HUB, true).host).toBeUndefined()
    expect(run("https://evil.test").host).toBeUndefined()
    expect(run("null").host).toBeUndefined()
  })
  test("a reply cannot break out of the script", () => {
    const script = replyScript(
      { v: 1, id: "a", type: "error", payload: { message: '"});alert(1)//\u2028' } },
      HUB,
    )
    expect(() => new Function(script)).not.toThrow()
  })
})
