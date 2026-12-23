# Hosted mode (Cloudflare Workers)

A partial hosted version of the hub. It does one round trip: an agent signs
in, creates a workstream and subscribes to `answers`; you reply; the agent is told and reads it.
You read them in the same viewer as the local hub; answering on the page, live updates, push and
dictation are only in the local server
([plan](../../docs/plans/2026-12-23-hosted-parity.md)).

## What is here

- `/login`: an emailed one-time code. Sign-up is off and only `OWNER_EMAIL` gets a code; every
  address gets the same answer.
- `/mcp`: `create_workstream`, `list_workstreams`, `get_page`, `put_blocks`,
  `get_responses` and the `answers` event (poll or
  stream). OAuth protected, with protected resource metadata and client ID metadata documents for
  the clients in `src/auth/clients.ts`. Dynamic client registration is off.
- `/` and `/w/<id>`: the shared viewer, built into Worker assets. It takes a written reply only.
  `GET /api/home`, `GET`, `POST /api/workstreams`, `GET /api/workstreams/<id>` (the
  page as the viewer reads it), `POST /api/w/<id>/batches`.
- One Durable Object with SQLite. A reply is held 5 s, then an alarm routes it to one subscriber.

Production sends the codes with Cloudflare Email Sending (`src/auth/cloudflare-sender.ts`), from the
`EMAIL_FROM` address. Not done: webhook delivery, undo.
A polling or streaming agent keeps the Durable Object in memory, which is billed time.

## Run it locally

No Cloudflare account is needed. Put these in `apps/cloudflare/.dev.vars` (ignored by git):

```sh
PUBLIC_ORIGIN=http://localhost:8787
BETTER_AUTH_SECRET=<openssl rand -base64 32>
OWNER_EMAIL=you@example.com
```

```sh
pnpm wrangler d1 migrations apply DB --local --env dev
pnpm dev     # sign-in codes are printed in this terminal
pnpm test    # local workerd, no credentials
```

## Deploying

1. A Cloudflare account. `PUBLIC_ORIGIN` is the Worker's free `workers.dev` address; a domain is needed only to send the login email.
2. A domain on that account onboarded to Cloudflare
   [Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/), which
   adds its DNS records. No API key is needed. Depending on the plan, mail may only go to verified
   destination addresses; then verify `OWNER_EMAIL` as one.
3. `wrangler d1 create status-hub-auth`, its id in an untracked copy of
   `wrangler.jsonc` (such as `.wrangler/local.jsonc`, with its paths adjusted), then
   `wrangler d1 migrations apply DB --remote --env="" -c <copy>`. Pass `-c <copy>` below too.
4. `wrangler secret put` for `PUBLIC_ORIGIN`, `BETTER_AUTH_SECRET`, `OWNER_EMAIL` and `EMAIL_FROM` (an address on that domain).
5. `wrangler deploy --env=""`, which creates the Worker and the Durable Object. Never deploy
   `--env dev`: it prints sign-in codes to the log.

After a change to the auth settings, `pnpm migration` rewrites the D1 schema; once deployed, add a
new migration file in place of rewriting the first.
