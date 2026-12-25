# Guidance eval

Opt-in: it drives a real model (`claude -p`, Haiku by default), so it costs money and is not in CI.
It compares the agent-facing text of two checkouts over six tasks, each on its own throwaway hub
with a simulated user. Both checkouts need their dependencies installed.

```sh
bun evals/guidance/run.ts --old ../old-checkout --new . --runs 2 --out results.json
```
