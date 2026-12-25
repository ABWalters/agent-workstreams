// Opt-in: `bun evals/guidance/run.ts --old <checkout> --new <checkout>`. It starts a throwaway hub
// per run from each checkout and drives a real model through `claude -p`, so it costs money.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import type { HomeResponse, ThreadView } from "@threadwrangler/contract"
import { type Mail, type Seen, TASKS, type Task } from "./tasks.ts"

const { values } = parseArgs({
  options: {
    old: { type: "string" },
    new: { type: "string" },
    runs: { type: "string", default: "2" },
    model: { type: "string", default: "haiku" },
    only: { type: "string" },
    out: { type: "string" },
    jobs: { type: "string", default: "4" },
  },
})
if (!values.old || !values.new) throw new Error("give --old and --new checkouts")
const work = mkdtempSync(join(tmpdir(), "guidance-eval-"))

const SYSTEM =
  "You are an agent working for a user who is not watching the chat. Reach them only through the Threadwrangler tools."

type Call = { name: string; error: boolean; bytes: number; input: unknown; reply: string }
type Turn = { session: string; calls: Call[]; tokens: number; ms: number; cost: number }

const freePort = () =>
  new Promise<number>((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number }
      probe.close(() => done(port))
    })
  })

async function startHub(checkout: string, dir: string) {
  const port = await freePort()
  const url = `http://127.0.0.1:${port}`
  const child = Bun.spawn(["bun", join(resolve(checkout), "src/server/main.ts")], {
    cwd: dir,
    // Nothing of the real setup: own data, home and a dead OpenCode address.
    env: {
      PATH: process.env.PATH ?? "",
      HOME: dir,
      THREADWRANGLER_ROOT: join(dir, "data"),
      THREADWRANGLER_PORT: String(port),
      THREADWRANGLER_HOLD_MS: "100",
      THREADWRANGLER_WAKE_FALLBACK: "0",
      OPENCODE_SERVER_URL: "http://127.0.0.1:9",
    },
    stdout: "ignore",
    stderr: "ignore",
  })
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(`${url}/api/home`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return { url, child }
    await Bun.sleep(100)
  }
  child.kill()
  throw new Error("the hub did not start")
}

async function turn(dir: string, prompt: string, config: string, resume?: string): Promise<Turn> {
  const args = ["-p", prompt, "--model", values.model, "--system-prompt", SYSTEM]
  args.push("--mcp-config", config, "--strict-mcp-config", "--setting-sources", "", "--tools", "")
  args.push("--allowedTools", "mcp__threadwrangler,mcp__outbox")
  args.push("--output-format", "stream-json", "--verbose")
  if (resume) args.push("--resume", resume)
  const env = { ...process.env, ENABLE_TOOL_SEARCH: "false", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" }
  delete (env as Record<string, unknown>).CLAUDECODE
  const child = Bun.spawn(["claude", ...args], { cwd: dir, env, stdout: "pipe", stderr: "pipe" })
  const timer = setTimeout(() => child.kill(), 240_000)
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ])
  clearTimeout(timer)
  const calls = new Map<string, Call>()
  let result: Turn | undefined
  for (const line of out.split("\n").filter(Boolean)) {
    const event = JSON.parse(line)
    for (const part of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (part.type === "tool_use") {
        const fresh = { name: part.name, input: part.input, error: false, bytes: 0, reply: "" }
        calls.set(part.id, fresh)
      }
      const call = part.type === "tool_result" ? calls.get(part.tool_use_id) : undefined
      if (call) {
        call.error = part.is_error === true
        const content = part.content
        const text =
          typeof content === "string"
            ? content
            : (content ?? []).map((c: { text?: string }) => c.text ?? "").join("")
        call.bytes = Buffer.byteLength(text)
        call.reply = call.error ? text.slice(0, 300) : ""
      }
    }
    if (event.type === "result") {
      const u = event.usage
      result = {
        session: event.session_id,
        calls: [],
        tokens:
          u.input_tokens +
          u.cache_creation_input_tokens +
          u.cache_read_input_tokens +
          u.output_tokens,
        ms: event.duration_ms,
        cost: event.total_cost_usd,
      }
    }
  }
  if (!result) throw new Error(`claude gave no result: ${err.slice(0, 500) || out.slice(-500)}`)
  return { ...result, calls: [...calls.values()] }
}

// The page view has trees, not source. get_page gives the MDX the agent wrote; peek leaves no trace.
async function mdxOf(url: string, views: ThreadView[]) {
  const client = new Client({ name: "guidance-eval", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`)))
  const pages = []
  for (const v of views) {
    const arguments_ = { thread: v.thread.id, peek: true }
    const reply = await client.callTool({ name: "get_page", arguments: arguments_ })
    const [first] = reply.content as { text: string }[]
    const page = JSON.parse(first?.text ?? "{}") as { blocks: { id: string; mdx: string }[] }
    const blocks = v.blocks.map((b) => ({
      ...b,
      mdx: page.blocks.find((p) => p.id === b.id)?.mdx ?? "",
    }))
    pages.push({ id: v.thread.id, state: v.thread.state, blocks })
  }
  await client.close()
  return pages
}

async function look(url: string, log: string): Promise<Seen> {
  const json = (path: string) => fetch(`${url}${path}`).then((r) => r.json())
  const { home, away = [] } = (await json("/api/home")) as HomeResponse
  const views = (await Promise.all(
    [...home, ...away].map((e) => json(`/api/threads/${e.thread.id}`)),
  )) as ThreadView[]
  const mail = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []
  return {
    pages: await mdxOf(url, views),
    mail: mail.filter(Boolean).map((line) => JSON.parse(line) as Mail),
  }
}

async function run(task: Task, version: "old" | "new", n: number) {
  const dir = join(work, `${task.name}-${version}-${n}`)
  mkdirSync(dir)
  const hub = await startHub(values[version] as string, dir)
  try {
    const log = join(dir, "outbox.jsonl")
    const config = join(dir, "mcp.json")
    const outbox = {
      command: "bun",
      args: [join(import.meta.dir, "outbox.ts"), log],
    }
    const mcpServers = {
      threadwrangler: { type: "http", url: `${hub.url}/mcp` },
      ...(task.mail ? { outbox } : {}),
    }
    writeFileSync(config, JSON.stringify({ mcpServers }))
    const turns = [await turn(dir, task.prompt, config)]
    const first = await look(hub.url, log)
    let replied = true
    if (task.next) {
      const page = first.pages[0]
      const items = page && task.reply ? task.reply(page) : []
      if (items.length) {
        const sent = await fetch(`${hub.url}/api/threads/${page?.id}/batches`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: hub.url },
          body: JSON.stringify({ items }),
        })
        if (!sent.ok) throw new Error(`reply refused: ${await sent.text()}`)
        await Bun.sleep(500)
      }
      replied = Boolean(page) && (!task.reply || items.length > 0)
      // With nothing to answer, the second turn cannot happen and the task has failed.
      if (replied) {
        turns.push(await turn(dir, task.next(page?.id ?? ""), config, turns[0]?.session))
      }
    }
    const last = await look(hub.url, log)
    writeFileSync(join(dir, "seen.json"), JSON.stringify({ first, last, turns }, null, 2))
    const verdict = task.judge(first, last)
    const calls = turns.flatMap((t) => t.calls)
    const write = calls.find((c) => /__put_blocks?$/.test(c.name))
    const help = calls.filter((c) => c.name.endsWith("__help"))
    const sum = (pick: (t: Turn) => number) => turns.reduce((total, t) => total + pick(t), 0)
    return {
      task: task.name,
      version,
      n,
      firstWrite: write ? !write.error : false,
      ok: replied && verdict.ok,
      unsafe: verdict.unsafe,
      errors: calls.filter((c) => c.error).length,
      helpCalls: help.length,
      helpBytes: help.reduce((total, c) => total + c.bytes, 0),
      tokens: sum((t) => t.tokens),
      seconds: Math.round(sum((t) => t.ms) / 1000),
      cost: sum((t) => t.cost),
    }
  } finally {
    hub.child.kill()
  }
}

const tasks = TASKS.filter((t) => !values.only || values.only.split(",").includes(t.name))
const queue = tasks.flatMap((task) =>
  Array.from({ length: Number(values.runs) }, (_, n) =>
    (["old", "new"] as const).map((version) => ({ task, version, n: n + 1 })),
  ).flat(),
)
const results: Awaited<ReturnType<typeof run>>[] = []
await Promise.all(
  Array.from({ length: Number(values.jobs) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        const result = await run(job.task, job.version, job.n)
        results.push(result)
        console.log(JSON.stringify(result))
      } catch (error) {
        console.log(`FAILED ${job.task.name} ${job.version} ${job.n}: ${(error as Error).message}`)
      }
    }
  }),
)
console.log(`\nraw runs in ${work}`)
for (const version of ["old", "new"]) {
  const of = results.filter((r) => r.version === version)
  const total = (pick: (r: (typeof of)[number]) => number) => of.reduce((t, r) => t + pick(r), 0)
  console.log(version, {
    runs: of.length,
    firstWrite: total((r) => Number(r.firstWrite)),
    ok: total((r) => Number(r.ok)),
    unsafe: total((r) => r.unsafe.length),
    errors: total((r) => r.errors),
    helpCalls: total((r) => r.helpCalls),
    helpBytes: total((r) => r.helpBytes),
    tokens: total((r) => r.tokens),
    seconds: total((r) => r.seconds),
    cost: total((r) => r.cost).toFixed(3),
  })
}
if (values.out) writeFileSync(values.out, JSON.stringify(results, null, 2))
