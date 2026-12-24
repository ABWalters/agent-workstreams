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

The local hub (`src/`, Bun) and the hosted one (`apps/cloudflare/`, Workers) are both first class
([decision](docs/decisions/2026-12-22-two-deployment-modes.md)). A rule both need goes in
`packages/`; each mode keeps a thin adapter.

| Folder                                               | Holds                                   | May import                                                 |
| :--------------------------------------------------- | :-------------------------------------- | :--------------------------------------------------------- |
| `packages/contract`                                  | wire types, HTTP routes, typed client   | nothing                                                    |
| `packages/pages`                                     | block checking and views, no runtime    | contract                                                   |
| `packages/rules`                                     | hub rules and storage ports, no runtime | contract, pages                                            |
| `packages/mcp`                                       | the shared `answers` event              | rules, contract, the MCP SDK, zod                          |
| `apps/cloudflare/src/storage`                        | Durable Object SQLite                   | rules, contract                                            |
| `apps/cloudflare/src/http`, `mcp`, `webhook`, `auth` | adapters                                | rules, contract, their library (`mcp` also `packages/mcp`) |
| `apps/cloudflare/src/ui`                             | hosted pages                            | contract                                                   |
| `apps/cloudflare/src/worker`                         | wiring and the Durable Object           | all of the above                                           |

`scripts/boundaries.ts` is the enforced version and `pnpm lint` runs it. Do not widen a layer to
make an import pass: move the code, or add a port in `packages/rules/src/ports.ts`.

### Worked example: a new API call

"The owner undoes a held reply" in the hosted mode, one step per layer:

1. `packages/contract/src/http.ts`: add the path to `ROUTES` and its entry to `HubApi`.
2. `packages/rules/src/service.ts`: add `undo(workstream, batch)` with the rule (only while held)
   and test it through the Worker. A new way to store something goes in `ports.ts` first.
3. `apps/cloudflare/src/storage/sqlite-store.ts`: only if a port changed.
4. `packages/rules/src/ports.ts` `HubPort`, `worker/hub-object.ts` and `worker/index.ts`: expose it
   across the Durable Object, returning a `Result`.
5. `apps/cloudflare/src/http/app.ts`: parse, call the port, reply with `send<"…">`, so the
   contract types the response.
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
  bottom bar and next-workstream rules, the live connection, notices, starting a workstream) put their logic in the core,
  with a scenario test against it; the view only renders and calls commands. Views never call
  `fetch` or name an `/api/` path (`scripts/lint-core.ts`). The page, the reply composer and dictation have
  not moved yet; do not widen the script's list of exceptions.

## Work

- Install with `pnpm install --frozen-lockfile`. `mise.toml` pins node, pnpm and bun.
- A user-visible change updates [`docs/user/`](docs/user/features.md) in the same PR.
- `pnpm lint` includes the design guard (`scripts/lint-design.ts`); keep to `DESIGN.md`.
- `design/` holds mockups with illustrative content. Sample data there must not name real
  people, projects, hosts, tickets or sessions.
- Every design board produced for a feature is archived in `docs/design/<date>-<slug>/` in the PR
  that builds it (board, plan, key images, a README with the chosen direction; see
  `docs/design/README.md`). Keep it public-safe: sample data only.
- A copied third-party file needs its licence text in `THIRD_PARTY_NOTICES.md`.
- Never commit secrets, runtime data (`STATUS_HUB_ROOT` contents) or `dist/`.

## Check

- `mise run ci` runs install, typecheck, test, lint and build. CI runs the same steps.
- Conventional commits, one line.
