# Deploying the hosted hub

[`alchemy.run.ts`](alchemy.run.ts) describes everything on Cloudflare. It reads the shared
settings from [`wrangler.jsonc`](../../apps/cloudflare/wrangler.jsonc). Your own values and the
state never go in the repo.

## Before the first deploy

- A Cloudflare account, and a domain onboarded to
  [Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) for the
  sign-in mail. Depending on the plan, verify your own address as a destination too.
- `~/.config/threadwrangler/deploy.json` (another path: `THREADWRANGLER_DEPLOY_CONFIG`):

  ```json
  { "publicOrigin": "https://<name>.<subdomain>.workers.dev", "ownerEmail": "you@example.com" }
  ```

  `turnstileDomains` is optional: list every host the widget serves. It replaces the widget's list.
- Credentials with rights to Workers, D1 and Turnstile: an `alchemy login` profile, or `CI=true`
  with `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.

## Deploy

```sh
pnpm --filter @threadwrangler/deploy plan        # changes nothing
pnpm --filter @threadwrangler/deploy deploy:hub  # builds the viewer, then deploys
```

State goes to `~/.local/state/threadwrangler/alchemy` (`ALCHEMY_DIR` overrides it). It holds secrets:
keep it private and back it up.

On a new setup, then set the two secrets Alchemy does not manage, with a copy of `wrangler.jsonc`
or `--name threadwrangler`:

```sh
openssl rand -base64 32 | wrangler secret put BETTER_AUTH_SECRET --name threadwrangler
wrangler secret put EMAIL_FROM --name threadwrangler   # an address on your mail domain
```

Alchemy leaves secrets it did not upload alone, so redeploys and adoption keep them.

## Adopting a Worker that wrangler deployed

Adopt the database and widget first, so the second run can read the Worker's inputs:

```sh
pnpm --filter @threadwrangler/deploy deploy:hub --adopt --include Auth --include Login
pnpm --filter @threadwrangler/deploy deploy:hub --adopt
```

- The plan lists the Worker as `create` even when it exists: its bindings are only known on apply.
  The apply reads the Worker first (the log says `Worker read: found`), then updates it.
- Adopting the database copies wrangler's `d1_migrations` history into `__alchemy_migrations`.
  It is one way: export the database first (`wrangler d1 export`).
- From then on, do not use `wrangler deploy` or `wrangler d1 migrations apply` on these resources.
  `wrangler secret` and `wrangler d1 execute` still work.

The database, widget and Worker are marked to be retained, so `alchemy destroy` leaves them.
