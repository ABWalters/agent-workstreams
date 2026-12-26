# Contributing

Report a bug or suggest a change as a GitHub issue. Include what you ran, what you expected and
what happened.

To change the code:

1. Install the tools in `mise.toml` and the packages: `mise install` and `pnpm install --frozen-lockfile`.
2. Make the change, and run `mise run ci` (install, typecheck, test, lint and build). Fix what
   fails in your change.
3. Open a pull request with one conventional-commit title line, such as `fix(server): ...`.

`AGENTS.md` lists the rules that apply to agents working in this repo; they apply to people too.

This is a personal project with one maintainer. Replies are best effort. Report security problems
as described in [SECURITY.md](SECURITY.md).
