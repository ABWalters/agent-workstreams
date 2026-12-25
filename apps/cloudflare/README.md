# Hosted mode (Cloudflare Workers)

The hosted version of the server. It runs the same rules as the local one
(`packages/rules`), so you answer, comment, undo, snooze and follow a page live the same way. An
agent is told through the `answers` event and reads with `get_responses`. Start a thread,
dictation, settings and push are only in the local server
([plan](../../docs/plans/2026-12-23-hosted-parity.md)).

## What is here

- `/login`: an emailed one-time code. Sign-up is off and only `OWNER_EMAIL` gets a code; every
  address gets the same answer. See [Security](#security).
- `/mcp`: every agent tool and the `answers` event (poll or stream), from the same server code as
  the local server (`packages/mcp`). Skills are offered as prompts. A request is at most 1 MB, so
  `put_asset` takes pictures up to about 750 KB; `file=` paths are refused (the server cannot read your
  disk). OAuth protected, with protected resource metadata and client ID metadata documents for the
  clients in `src/auth/clients.ts`. Dynamic client registration is off.
- The iOS app signs in with OAuth (code and PKCE) as the client the server itself describes at
  `/oauth/app-client.json`, and calls `/api/` and `/events` with its token.
- The sign-in and consent pages are in `src/ui/`; their fonts are served from `/fonts/`.
- `/` and `/thread/<id>`: the shared viewer, built into Worker assets, with its API under `/api/`
  (the shared routes in `packages/rules/src/api.ts`) and its live stream on `/events`.
- One Durable Object with SQLite per account. The account id is a random id stored by address
  (`src/auth/account.ts`), and a request reaches only the one its session or token was verified
  for. A send is held 5 s, so it can be undone, then routed to one
  subscriber. A subscription not heard from for a minute has ended. An alarm ends holds and
  snoozes.

Production sends the codes with Cloudflare Email Sending (`src/auth/cloudflare-sender.ts`), from the
`EMAIL_FROM` address. Not done: webhook delivery.
A polling or streaming agent, or an open viewer, keeps the Durable Object in memory, which is billed time.

## Bring threads over from a local server

1. On the machine with the local server, count what would move: `pnpm threadwrangler export`. It only
   reads the data, and lists what cannot carry over.
2. Write the file: `pnpm threadwrangler export --out threads.json`.
3. Sign in to the hosted server, open `/import` and choose the file. The server first says what it would
   do; press **Import** to do it. Then delete the file, which holds your threads.

Only threads that are neither finished nor archived move, with their blocks, questions, replies,
comments, pictures, status and snooze. A thread the server already has is left alone, so a second run
only adds what is missing. Not moved: which session owns a thread, attached files, start requests,
settings and notification devices. A reply no agent had read waits for the next one that subscribes.
Stop using the local server for a thread once it has moved: the two are not kept in step.

## Security

- One owner. One rule, `src/auth/may-use.ts`, allows only `OWNER_EMAIL`, at sign-in, authorize,
  consent, every token issue and refresh, and on every request.
- Codes: 6 digits, 5 minutes, 3 tries, single use. Mail to the owner: 1 per minute, 5 per hour,
  20 per day, whoever asks. The form needs Turnstile.
- Sessions last 14 days. Access tokens last 15 minutes, and an event stream ends with its token.
  Refresh tokens rotate, lapse after 14 idle days and end 90 days after the sign-in.
- The app's token has the scope `app` and the audience `<origin>/api`: it can do what you can in the
  viewer, and nothing on `/mcp`. Only the app's client can ask for it, and agent tokens are refused
  by the viewer's routes.
- Consent: the app is asked at every sign-in, and its consent is never remembered, so a browser
  that is already signed in is asked again. Allow it only if you started the sign-in yourself.
  Another app on the same phone could claim the `threadwrangler://` scheme with the same public
  client ID; only an `https` redirect with associated domains would close that.
- Sign everyone out (browsers, apps and agents): `pnpm revoke-all -c <your config copy>`. Open streams
  end within 15 minutes. Do this after changing `OWNER_EMAIL`.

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

[`infra/cloudflare`](../../infra/cloudflare/README.md) holds the whole hosted setup as
[Alchemy](https://alchemy.run) code: the Worker, its Durable Object, the D1 database and its
migrations, the assets, the rate limit, the mail binding and the Turnstile widget. Follow its README.
`wrangler.jsonc` here is for local development and tests, and the deploy reads its settings from it.

After a change to the auth settings, `pnpm migration` rewrites the D1 schema; once deployed, add a
new migration file in place of rewriting the first.

## Logs

Workers Logs is on. [What is logged and where to look](../../docs/debugging.md#hosted-logs).
