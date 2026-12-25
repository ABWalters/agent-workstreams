// The put_asset tool: uploads one picture to a thread, for an agent that cannot give the hub a
// file path (the hub may run on another machine). The reply names the stored asset for <Image asset=>.
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "@threadwrangler/rules"
import { HubError } from "@threadwrangler/rules"
import { z } from "zod"
import { textResult } from "./card.ts"
import { toolText } from "./guidance.ts"

// The session-lease hook from server.ts: a call that names a thread renews the caller's lease.
type Lease = (ctx: { mcpReq: { _meta?: Record<string, unknown> } }, thread: string) => void

const param = (tool: "put_asset" | "get_asset", name: string) => toolText(tool).param(name)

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
      description: toolText("put_asset").description,
      inputSchema: z.object({
        thread: z.string().describe(param("put_asset", "thread")),
        name: z.string().describe(param("put_asset", "name")),
        base64: z.string().describe(param("put_asset", "base64")),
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
      description: toolText("get_asset").description,
      inputSchema: z.object({
        asset: z.string().describe(param("get_asset", "asset")),
        thread: z.string().optional().describe(param("get_asset", "thread")),
        request: z.string().optional().describe(param("get_asset", "request")),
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
