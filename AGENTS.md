# AGENTS.md

This is a public repo: never commit personal details, machine paths, host names, secrets or
private project names. Scope: this repo only. It is Threadwrangler, one Bun and Solid app, with shared packages for other
clients. Read `README.md` for what it
does and how to run it, and `DESIGN.md` for the visual rules.

## Public repo

This repo is public (or will be).

- Keep personal config, details and data out of everything, including mocks, designs, fixtures
  and sample data. Use made-up examples.
- Never commit secrets or personal or sensitive information.
- Design secrets handling, CI workflows and automation to resist attack, including from
  untrusted pull requests and input.

## Two modes, one core

The local server (`src/`, Bun) and the hosted one (`apps/cloudflare/`, Workers) are both first class
([decision record](docs/decisions/2026-12-22-two-deployment-modes.md)). A rule both need goes in
`packages/`; each mode keeps a thin adapter.

| Folder                                               | Holds                                 | May import                                                 |
| :--------------------------------------------------- | :------------------------------------ | :--------------------------------------------------------- |
| `packages/contract`                                  | wire types, HTTP routes, typed client | nothing                                                    |
| `packages/guidance`                                  | agent text and its loader             | nothing                                                    |
| `packages/pages`                                     | block checking and views, no runtime  | contract                                                   |
| `packages/rules`                                     | the server and its storage ports      | contract, pages, core (`node:crypto`, `node:path`)         |
| `packages/mcp`                                       | the shared MCP server and `answers`   | rules, contract, the MCP SDK, zod                          |
| `apps/cloudflare/src/storage`                        | Durable Object SQLite                 | rules, contract                                            |
| `apps/cloudflare/src/http`, `mcp`, `webhook`, `auth` | adapters                              | rules, contract, their library (`mcp` also `packages/mcp`) |
| `apps/cloudflare/src/ui`                             | hosted pages                          | contract                                                   |
| `apps/cloudflare/src/worker`                         | wiring and the Durable Object         | all of the above                                           |

`scripts/boundaries.ts` is the enforced version and `pnpm lint` runs it. Do not widen a layer to
make an import pass: move the code, or add a port in `packages/rules/src/ports.ts`.

### Worked example: a new API call

"The owner undoes a held reply" in the hosted mode, one step per layer:

1. `packages/contract/src/http.ts`: add the path to `ROUTES` and its entry to `HubApi`.
2. `packages/rules/src/hub/hub.ts`: add the rule (`undoBatch`: only while held). A new way to
   store something goes in `hub/ports.ts` first.
3. `apps/cloudflare/src/storage/sqlite-store.ts`: only if a port changed.
4. `packages/rules/src/api.ts`: for a route both modes serve, parse, call the server and type the
   reply with `satisfies HubApi["…"]["response"]`, so the contract checks it.
5. A route only one mode has stays in its adapter: `src/http/app.ts`, or
   `apps/cloudflare/src/worker/serve-api.ts` behind the guard in `src/http/app.ts`.
6. `apps/cloudflare/test/`: drive it through `exports.default.fetch` as the owner, and as nobody.

Clients call it with `hubClient` from the contract.

The hosted mode has its own notes in [`apps/cloudflare/README.md`](apps/cloudflare/README.md).

## Layers

- `packages/contract`: wire types, ids and the native bridge schema. No dependencies. `apps/ios`
  imports its files by path.
- `packages/core`: the headless logic every client shares (controllers with
  `getSnapshot`/`subscribe`/commands, mutations, business rules; TanStack Query core for server
  state). No Solid, React or DOM: the platform comes in through `src/ports.ts`.
- `src/ui`: Solid views and the browser's side of the ports (`platform.ts`).
- New features in an area that has moved (Home, Snooze and Archive, the Activity rows, nudges, the
  bottom bar and next-thread rules, the live connection, notices, starting a thread) put their logic in the core,
  with a scenario test against it; the view only renders and calls commands. Views never call
  `fetch` or name an `/api/` path (`scripts/lint-core.ts`). The web's reply composer and dictation have not
  moved yet; do not widen the script's list of exceptions.

## Work

- Install with `pnpm install --frozen-lockfile`. `mise.toml` pins node, pnpm and bun.
- Debugging server behaviour (a status, a nudge, a wake, an agent's tool call): run
  `pnpm threadwrangler explain <thread>` first ([how](docs/debugging.md)).
- A user-visible change updates [`docs/user/`](docs/user/features.md) in the same PR.
- `pnpm lint` includes the design guard (`scripts/lint-design.ts`); keep to `DESIGN.md`.
- `design/` holds mockups with illustrative content. Sample data there must not name real
  people, projects, hosts, tickets or sessions.
- Every design board produced for a feature is archived in `docs/design/<date>-<slug>/` in the PR
  that builds it (board, plan, key images, a README with the chosen direction; see
  `docs/design/README.md`). Keep it public-safe: sample data only.
- A copied third-party file needs its licence text in `THIRD_PARTY_NOTICES.md`.
- When you change product terms in UI, code, guidance or docs, use the names in the
  [glossary](GLOSSARY.md) and update it when a meaning intentionally changes.
- Agent-facing text (MCP instructions, help topics, tool descriptions, server prompts and reminders) is
  Markdown in `packages/guidance/text/`, with an index there. Edit the file, not the TypeScript
  ([decision record](docs/decisions/2026-12-25-agent-text-in-markdown.md)).
- Never commit secrets, runtime data (`THREADWRANGLER_ROOT` contents) or `dist/`.

## Check

- `mise run ci` runs install, typecheck, test, lint and build. CI runs the same steps.
- Conventional commits, one line.
