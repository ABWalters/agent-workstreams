# Deploying the hosted server

[`alchemy.run.ts`](alchemy.run.ts) describes everything on Cloudflare. It reads the shared
settings from [`wrangler.jsonc`](../../apps/cloudflare/wrangler.jsonc). Your own values and the
state never go in the repo.

`pnpm --filter @threadwrangler/deploy check:bundle` builds the Worker with Alchemy's bundler and
starts it in local workerd, without an account. CI runs it as part of `pnpm build`.

## Before the first deploy

- A Cloudflare account, and a domain onboarded to
  [Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) for the
  sign-in mail. Depending on the plan, verify your own address as a destination too.
- `~/.config/threadwrangler/deploy.json` (another path: `THREADWRANGLER_DEPLOY_CONFIG`):

  ```json
  { "publicOrigin": "https://<name>.<subdomain>.workers.dev", "ownerEmail": "you@example.com" }
  ```

  Optional:
  - `turnstileDomains`: every host the widget serves. It replaces the widget's list.
  - `domain`: a custom domain for the Worker, e.g. `hub.example.com`, in a zone of the same
    account. `publicOrigin` must be `https://` and that name. Sign-in works only there.
  - `workersDev`: `false` turns the `workers.dev` address off.
  - `jurisdiction`: `"eu"` (or `"fedramp"`) keeps the auth database and each account's server there.
    It does not restrict where the Worker runs, or cover the sign-in mail.
  - `copyToken`: offers the [one-time copy](#one-time-copy-to-per-account-servers).
- Credentials with rights to Workers, D1 and Turnstile, in the environment:
  `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. The deploy scripts set `CI=true` for Alchemy
  themselves. Without `CI=true`, Alchemy ignores the token and uses its stored `default` profile,
  which can fail with "Forbidden". A missing variable stops the script with an error.

## Deploy

```sh
export CLOUDFLARE_ACCOUNT_ID=<your-account-id>
export CLOUDFLARE_API_TOKEN=<token>               # keep it out of shell history and the repo
pnpm --filter @threadwrangler/deploy plan         # changes nothing
pnpm --filter @threadwrangler/deploy deploy:hub   # builds the viewer, then deploys
```

Both commands go through [`scripts/alchemy.sh`](scripts/alchemy.sh), which checks the two variables
and sets `CI=true`. Run `alchemy` directly and the `CI=true` step is skipped, so use the scripts.

State goes to `~/.local/state/threadwrangler/alchemy` (`ALCHEMY_DIR` overrides it). It holds secrets:
keep it private and back it up.

On a new setup, then set the two secrets Alchemy does not manage, with a copy of `wrangler.jsonc`
or `--name threadwrangler`:

```sh
openssl rand -base64 32 | wrangler secret put BETTER_AUTH_SECRET --name threadwrangler
wrangler secret put EMAIL_FROM --name threadwrangler   # an address on your mail domain
```

Alchemy leaves secrets it did not upload alone, so redeploys and adoption keep them.

## One-time copy to per-account servers

Each account now has its own Durable Object. A server deployed before this has all its threads in one
object, which **the new code does not read**: until you copy, the server looks empty. Nothing is
deleted, and the old object is only read. Stop your agents until the copy is done, because what
they write before it lands in the new server and makes the copy refuse.

1. Back up: `wrangler d1 export threadwrangler-auth --remote --output auth-backup.sql` (keep it
   private), and the Alchemy state folder.
2. In `deploy.json` set `"copyToken"` to `openssl rand -hex 32`, plus `jurisdiction` and `domain` if you want them
   now. Changing the jurisdiction later reaches empty servers, and no step here copies those. With a new
   domain, add it to `turnstileDomains` if you set that.
3. Run `plan`, then `deploy:hub`. With a jurisdiction the plan creates a second database,
   `threadwrangler-auth-eu`, and drops the first from the stack without deleting it (it is
   retained). Stop if the plan would delete a database or the Worker.
4. With a new `publicOrigin`: add the mail domain to Email Sending and update `EMAIL_FROM`.
5. Auth data. A new `publicOrigin` ends every session and token, which were issued for the old one,
   and the next sign-in makes your user and account again: there is nothing to copy. With the same
   origin and a new database, either sign in again (agents and the app too) or, before anyone
   signs in, copy the rows:

   ```sh
   wrangler d1 export threadwrangler-auth --remote --no-schema --output auth.sql \
     $(for t in user jwks oauthClient oauthResource oauthClientResource session \
       oauthRefreshToken oauthConsent hub_account; do printf -- '--table %s ' $t; done)
   sed -i 's/^INSERT INTO/INSERT OR REPLACE INTO/' auth.sql
   wrangler d1 execute threadwrangler-auth-eu --remote --file auth.sql && rm auth.sql
   ```

   Leave out `hub_account` if the old database has no such table. These commands need a copy of
   `wrangler.jsonc` (`-c`) that names both databases with their ids.
6. Send the token, after step 5 and before using the server:

   ```sh
   curl -X POST -H "authorization: Bearer $COPY_TOKEN" "$ORIGIN/admin/copy-old-hub"
   ```

   It answers with the rows copied and the row counts of the old and new server, per table. If it stops
   part way, run it again. Once done it answers 409, with the counts.
7. Check your threads, pictures and archives. Then remove `copyToken` and deploy again.
8. With a new origin, point the app (`EXPO_PUBLIC_HUB_URL`) and each agent's MCP address at it.

Back out before step 7 is trusted by deploying the previous commit with the previous `deploy.json`:
the old database and object are as they were, without anything written since. If the stack had
dropped the first database, add `--adopt` so it is found again.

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
