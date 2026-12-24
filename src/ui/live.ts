// The core's live connection (packages/core/src/live.ts), over this browser.
import { connectLive as connect, coalesce as gather, type LiveHandlers } from "@threadwrangler/core"
import { nextFrame, ports } from "./platform.ts"

export const connectLive = (handlers: LiveHandlers) => connect(handlers, ports)
export const coalesce = (fn: () => void) => gather(fn, nextFrame)
