// `threadwrangler explain <thread>`: why a thread has its status, whether it would be nudged, and
// what happened to it. Reads the data root only. It prints ids, kinds and times, never page
// contents or what the user wrote.
import { existsSync } from "node:fs"
import { type DeskPort, type Explanation, Hub } from "@threadwrangler/rules"
import { loadConfig } from "../server/create.ts"
import { SettingsStore } from "../settings/store.ts"
import { readDeliveries } from "../store/delivery-log.ts"
import { ReadOnlyStore } from "../store/read-only.ts"
import { readToolCalls } from "../store/tool-calls.ts"

const SHOWN = 60

export function explain(
  thread: string,
  options: { env?: NodeJS.ProcessEnv; all?: boolean; now?: () => Date } = {},
): string {
  const config = loadConfig(options.env)
  if (!existsSync(config.root)) throw new Error(`no data at ${config.root}`)
  const settings = new SettingsStore(config.root, {
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    nudgeMinutes: config.staleMinutes,
    undoSeconds: Math.round(config.holdMs / 1000),
    languages: [],
    model: "",
  })
  const noWake = async () => ({ delivered: false, reason: "explain never wakes" })
  const hub = new Hub(new ReadOnlyStore(config.root), noWake, () => ({}) as DeskPort, {
    staleMinutes: config.staleMinutes,
    chosen: () => settings.get(),
    now: options.now,
  })
  const found = hub.explain(thread)
  const calls = readToolCalls(config.root)
    .filter((c) => c.thread === thread)
    .map(
      (c): Line => [
        c.at,
        `tool  ${c.tool} by ${c.session ?? "no session"}, ${c.argBytes} B in, ${c.ok ? "ok" : "ERROR"}${c.text ? `: ${c.text}` : ""}`,
      ],
    )
  // Errors that named no thread are shown too: one of them may be why.
  const delivery = readDeliveries(config.root)
    .filter((l) => l.thread === thread || (!l.thread && l.event.endsWith("error")))
    .map(({ at, event, thread: _thread, stack: _stack, ...rest }): Line => {
      const fields = Object.entries(rest).map(([key, value]) => `${key}=${value}`)
      return [at, ["log  ", event, ...fields].join(" ")]
    })
  const timeline = [...record(found), ...calls, ...delivery].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )
  const shown = options.all ? timeline : timeline.slice(-SHOWN)
  return [
    `${thread}: ${found.status} (state ${found.state}${found.shelf ? `, ${found.shelf}` : ""}, turn ${found.turn.turn} since ${found.turn.since ?? "never"})`,
    "",
    "Why this turn:",
    ...found.why.map((w) => `  - ${w}`),
    `  open questions: ${found.open.join(", ") || "none"}`,
    "",
    "Nudge:",
    `  button: ${found.stale ? `shown, idle ${found.stale.minutes} min` : "hidden (not the agent's turn, not idle long enough, or finished, blocked or put away)"}`,
    `  automatic: ${found.auto.due ?? "nothing due"}, ${found.auto.why}`,
    "",
    `Timeline (${shown.length} of ${timeline.length}${shown.length < timeline.length ? "; --all for the rest" : ""}):`,
    ...shown.map(([at, text]) => `  ${at}  ${text}`),
    "",
    "Not covered: live answer subscriptions (held in the server's memory) and whether the session still runs.",
  ].join("\n")
}

type Line = [at: string, text: string]

function record(found: Explanation): Line[] {
  const blocks = found.blocks.map(
    (b): Line => [b.updatedAt ?? "", `block ${b.id} (${b.kind}) last written, v${b.version}`],
  )
  const events = found.events.map((e): Line => {
    const on = "block" in e && e.block ? ` on ${e.block}` : ""
    const state = e.type === "state" ? ` ${e.state}` : ""
    return [e.at, `event ${e.type}${state}${on}`]
  })
  const batches = found.batches.flatMap((b): Line[] => {
    const name = b.nudge
      ? `nudge${b.nudge.auto ? " (automatic)" : ""}`
      : `send of ${b.items} item(s)`
    const wake = b.wake
      ? `${b.wake.delivered ? "delivered" : "failed"}${b.wake.via ? ` by ${b.wake.via}` : ""}${b.wake.reason ? `: ${b.wake.reason}` : ""}`
      : "no wake yet"
    const at = (when: string | undefined, text: string): Line[] => (when ? [[when, text]] : [])
    return [
      [b.at, `${name} ${b.id} made; now ${b.state}, ${wake}`],
      ...at(b.sentAt, `wake  ${b.id}`),
      ...at(b.pickedAt, `read  ${b.id} by the agent`),
      ...at(b.ackedAt, `reply ${b.id} answered by an agent write`),
    ]
  })
  return [...blocks, ...events, ...batches]
}
