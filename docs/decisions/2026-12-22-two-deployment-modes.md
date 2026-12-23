# Two deployment modes: local and hosted, one core

2026-12-22

## Decision

- **Local:** the Bun server on the user's machine, for private use. It stays first class and
  behaves as before: no sign-in, plain files.
- **Hosted:** Cloudflare Workers behind sign-in: Better Auth on D1 (email code, sign-up off, one
  allowlisted address), OAuth with client ID metadata documents for MCP clients (no dynamic
  registration), hub data in one SQLite Durable Object.
- Shared rules live in `packages/`; each mode is a thin adapter. Import boundaries are linted.

## Why

- Private use needs no account or cloud; a phone and remote agents need a reachable, signed-in hub.
- Agents maintain the code, so layer rules must fail the build, not rely on memory.

## Alternatives

- Hosted only: forces an account and a network for private use.
- Porting the local hub onto Workers in one step: 2,000 lines of synchronous file code at once.
- Hono RPC types for the contract: clients would import server code.

## Trade-off

- The modes share only part of the rules today (routing, answer reads, the `answers` event); the
  local hub still has its own batch logic until a later stage.
- Waking an agent in Claude Code is best effort (experimental events, a cap on unattended wakes);
  the answer always waits in the hub for `get_responses`.
