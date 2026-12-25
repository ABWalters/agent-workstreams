// The put_asset tool: uploads one picture to a thread, for an agent that cannot give the hub a
// file path (the hub may run on another machine). The reply names the stored asset for <Image asset=>.
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "@threadwrangler/rules"
import { HubError } from "@threadwrangler/rules"
import { z } from "zod"
import { textResult } from "./card.ts"

// The session-lease hook from server.ts: a call that names a thread renews the caller's lease.
type Lease = (ctx: { mcpReq: { _meta?: Record<string, unknown> } }, thread: string) => void

export function registerAssetTool(
  server: McpServer,
  hub: Hub,
  lease: Lease,
  // The bytes of an asset, by what hub.assetPath answers with.
  readAsset: (ref: string) => Uint8Array | undefined,
): void {
  server.registerTool(
    "put_asset",
    {
      description:
        'Upload one picture (png, jpg, gif, webp or svg, up to 5 MB) to a thread as base64. It is checked like a file=: the bytes must be the type the name gives, and an SVG is made canonical. Returns the asset name; show it with <Image asset="…" alt="…" />. Use it when you cannot give the server a file path. Call help with topic "images".',
      inputSchema: z.object({
        thread: z.string().describe("Thread id, for example billing-service."),
        name: z.string().describe("The file name with its extension, such as shot.png."),
        base64: z.string().describe("The file's bytes, base64 encoded."),
      }),
    },
    async ({ thread, name, base64 }, ctx) => {
      lease(ctx, thread)
      try {
        const asset = hub.putAsset(thread, name, base64)
        return textResult(
          `Stored ${name} in ${thread} as ${asset}. Show it with <Image asset="${asset}" alt="…" />.`,
        )
      } catch (error) {
        if (error instanceof HubError) return { ...textResult(error.message), isError: true }
        throw error
      }
    },
  )

  server.registerTool(
    "get_asset",
    {
      description:
        'Look at a picture the user attached to a response or a "start a thread" request. Pass thread (from get_responses, where each item lists its images) or request (from the wake message), and the asset name. Returns the image itself. Call help with topic "images".',
      inputSchema: z.object({
        asset: z.string().describe("The asset name, such as 3fa9c1d20b7e.jpg."),
        thread: z.string().optional().describe("The thread the response is on."),
        request: z.string().optional().describe("The request id, for a picture sent with one."),
      }),
    },
    async ({ asset, thread, request }, ctx) => {
      if (thread) lease(ctx, thread)
      if ((thread === undefined) === (request === undefined)) {
        return { ...textResult("Pass either thread or request, not both."), isError: true }
      }
      const path = thread ? hub.assetPath(thread, asset) : hub.desk.uploadPath?.(asset)
      const bytes = path ? readAsset(path) : undefined
      if (!path || !bytes) return { ...textResult(`No picture "${asset}" there.`), isError: true }
      const mimeType =
        MIME[path.slice(path.lastIndexOf(".")).toLowerCase()] ?? "application/octet-stream"
      return {
        content: [
          { type: "text" as const, text: `${asset} (${mimeType})` },
          { type: "image" as const, data: Buffer.from(bytes).toString("base64"), mimeType },
        ],
      }
    },
  )
}

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
}
