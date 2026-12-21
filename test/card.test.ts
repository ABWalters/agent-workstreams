import { describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { respondArguments } from "../src/ui/card-args.ts"
import { tempHub } from "./support.ts"

// A chat card answers through respond_from_card. What the user typed must reach the stored answer.
describe("the chat card's answer", () => {
  test("the card sends the typed text along with the chosen option", () => {
    const args = respondArguments("ship", {
      block: "decide",
      kind: "answer",
      question: "scope",
      choice: ["core"],
      text: "Keep the migration out",
    })
    expect(args).toEqual({
      workstream: "ship",
      block: "decide",
      kind: "answer",
      question: "scope",
      choice: ["core"],
      text: "Keep the migration out",
    })
  })

  test("a card answer with text reaches get_responses", async () => {
    const fixture = tempHub()
    const server: Server = createServer(
      createHandler({
        hub: fixture.hub,
        viewerDir: "/nonexistent",
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1",
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    const port = (server.address() as { port: number }).port
    const client = new Client({ name: "card-test", version: "1.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
    try {
      const meta = { "ai.opencode/sessionID": "ses_card_test" }
      await client.callTool({
        name: "create_workstream",
        arguments: { title: "Ship" },
        _meta: meta,
      })
      await client.callTool({
        name: "put_block",
        arguments: {
          workstream: "ship",
          id: "decide",
          mdx: `<Ask question="Which?">\n  <Option id="a">A</Option>\n  <Option id="b">B</Option>\n</Ask>`,
        },
        _meta: meta,
      })
      const sent = await client.callTool({
        name: "respond_from_card",
        arguments: {
          workstream: "ship",
          block: "decide",
          kind: "answer",
          choice: ["a"],
          text: "A, but only for the pilot",
          fingerprint: fixture.hub.view("ship").blocks.find((b) => b.id === "decide")?.fingerprint,
        },
      })
      expect(sent.isError).toBeFalsy()
      await fixture.hub.flushHeld()

      const responses = await client.callTool({
        name: "get_responses",
        arguments: { workstream: "ship" },
        _meta: meta,
      })
      const body = (responses.content as { text: string }[])[0]?.text ?? ""
      expect(body).toContain('"text": "A, but only for the pilot"')
      expect(body).toContain('"choice": [\n        "a"')
    } finally {
      await client.close()
      server.close()
      fixture.cleanup()
    }
  })
})
