# AGENTS.md

This is a public repo: never commit personal details, machine paths, host names, secrets or
private project names. Scope: this repo only. It is the status hub, one Bun and Solid app. Read `README.md` for what it
does and how to run it, and `DESIGN.md` for the visual rules.

## Work

- Install with `pnpm install --frozen-lockfile`. `mise.toml` pins node, pnpm and bun.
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
