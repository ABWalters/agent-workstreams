# Hosted mode (Cloudflare Workers)

The hosted version of the hub. It runs the same rules as the local one
(`packages/rules`), so you answer, comment, undo, snooze and follow a page live the same way. An
agent is told through the `answers` event and reads with `get_responses`. Start a thread,
dictation, settings and push are only in the local server
([plan](../../docs/plans/2026-12-23-hosted-parity.md)).

## What is here

- `/login`: an emailed one-time code. Sign-up is off and only `OWNER_EMAIL` gets a code; every
  address gets the same answer. See [Security](#security).
- `/mcp`: every agent tool and the `answers` event (poll or stream), from the same server code as
  the local hub (`packages/mcp`). Skills are offered as prompts. A request is at most 1 MB, so
  `put_asset` takes pictures up to about 750 KB; `file=` paths are refused (the hub cannot read your
  disk). OAuth protected, with protected resource metadata and client ID metadata documents for the
  clients in `src/auth/clients.ts`. Dynamic client registration is off.
- The iOS app signs in with OAuth (code and PKCE) as the client the hub itself describes at
  `/oauth/app-client.json`, and calls `/api/` and `/events` with its token.
- `/` and `/thread/<id>`: the shared viewer, built into Worker assets, with its API under `/api/`
  (the shared routes in `packages/rules/src/api.ts`) and its live stream on `/events`.
- One Durable Object with SQLite. A send is held 5 s, so it can be undone, then routed to one
  subscriber. A subscription not heard from for a minute has ended. An alarm ends holds and
  snoozes.

Production sends the codes with Cloudflare Email Sending (`src/auth/cloudflare-sender.ts`), from the
`EMAIL_FROM` address. Not done: webhook delivery.
A polling or streaming agent, or an open viewer, keeps the Durable Object in memory, which is billed time.

## Security

- One owner. `OWNER_EMAIL` is checked at sign-in, authorize, consent, every token issue and
  refresh, and on every request.
- Codes: 6 digits, 5 minutes, 3 tries, single use. Mail to the owner: 1 per minute, 5 per hour,
  20 per day, whoever asks. The form needs Turnstile.
- Sessions last 14 days. Access tokens last 15 minutes, and an event stream ends with its token.
  Refresh tokens rotate, lapse after 14 idle days and end 90 days after the sign-in.
- The app's token has the scope `app` and the audience `<origin>/api`: it can do what you can in the
  viewer, and nothing on `/mcp`. Only the app's client can ask for it, and agent tokens are refused
  by the viewer's routes. Allow the app's consent only when you started the sign-in yourself.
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

1. A Cloudflare account. `PUBLIC_ORIGIN` is the Worker's free `workers.dev` address; a domain is needed only to send the login email.
2. A domain on that account onboarded to Cloudflare
   [Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/), which
   adds its DNS records. No API key is needed. Depending on the plan, mail may only go to verified
   destination addresses; then verify `OWNER_EMAIL` as one.
3. `wrangler d1 create threadwrangler-auth`, its id in an untracked copy of
   `wrangler.jsonc` (such as `.wrangler/local.jsonc`, with its paths adjusted), then
   `wrangler d1 migrations apply DB --remote --env="" -c <copy>`. Pass `-c <copy>` below too.
4. `wrangler turnstile widget create threadwrangler-login --domain <hostname> --mode managed`, then
   `wrangler secret put` for `PUBLIC_ORIGIN`, `BETTER_AUTH_SECRET`, `OWNER_EMAIL`, `EMAIL_FROM`
   (an address on that domain), `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET`.
   In the config copy, restrict the mail binding to the owner:
   `"send_email": [{ "name": "EMAIL", "destination_address": "<OWNER_EMAIL, verified>" }]`.
5. `wrangler deploy --env=""`, which creates the Worker and the Durable Object. Never deploy
   `--env dev`: it prints sign-in codes to the log.

After a change to the auth settings, `pnpm migration` rewrites the D1 schema; once deployed, add a
new migration file in place of rewriting the first.
