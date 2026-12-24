#!/usr/bin/env bash
# One-off: deploys the hosted hub as a new Worker, `threadwrangler`, beside the old `status-hub`
# one. Delete after the cut-over. Run it yourself in a terminal: it asks for your two email
# addresses and nothing it handles is printed. Needs wrangler signed in, jq and openssl.
set -euo pipefail
umask 077

cd "$(dirname "$0")/../apps/cloudflare"
wrangler() { pnpm --silent exec wrangler "$@"; }

read -rp "Your workers.dev subdomain (the part before .workers.dev): " subdomain
read -rp "Sign-in email (OWNER_EMAIL): " owner
read -rp "Sender address for sign-in codes (EMAIL_FROM): " from
host="threadwrangler.$subdomain.workers.dev"

pnpm --dir ../.. install --frozen-lockfile --ignore-scripts
pnpm run viewer

mkdir -p .wrangler
config=.wrangler/local.jsonc
if ! wrangler d1 info threadwrangler-auth >/dev/null 2>&1; then
  wrangler d1 create threadwrangler-auth
fi
database="$(wrangler d1 info threadwrangler-auth --json | jq -r .uuid)"
# The copy is one folder deeper than wrangler.jsonc, so its paths are adjusted.
sed '/^\s*\/\//d' wrangler.jsonc |
  jq --arg id "$database" --arg owner "$owner" '
    .["$schema"] = "../node_modules/wrangler/config-schema.json"
    | .main = "../src/worker/index.ts"
    | .assets.directory = "../../../dist/viewer"
    | .d1_databases[0].database_id = $id
    | .d1_databases[0].migrations_dir = "../migrations"
    | .send_email = [{ name: "EMAIL", destination_address: $owner }]
    | del(.env)' >"$config"
wrangler d1 migrations apply DB --remote -c "$config"

# The existing Turnstile widget gets the new hostname; the old one stays for the old Worker.
widget="$(wrangler turnstile widget list --json |
  jq -r '.[] | select(.name == "status-hub-login" or .name == "threadwrangler-login") | .sitekey')"
[[ -n $widget ]] || { echo "no Turnstile widget found" >&2; exit 1; }
wrangler turnstile widget update "$widget" --name threadwrangler-login \
  --domain "$host" --domain "status-hub.$subdomain.workers.dev" >/dev/null

secrets="$(mktemp .wrangler/secrets.XXXXXX.json)"
trap 'rm -f "$secrets"' EXIT
wrangler turnstile widget get "$widget" --json |
  AUTH="$(openssl rand -base64 32)" ORIGIN="https://$host" OWNER="$owner" FROM="$from" \
    jq '{
      PUBLIC_ORIGIN: env.ORIGIN,
      BETTER_AUTH_SECRET: env.AUTH,
      OWNER_EMAIL: env.OWNER,
      EMAIL_FROM: env.FROM,
      TURNSTILE_SITE_KEY: .sitekey,
      TURNSTILE_SECRET: .secret
    }' >"$secrets"
jq -e '.TURNSTILE_SECRET and .TURNSTILE_SITE_KEY' "$secrets" >/dev/null ||
  { echo "could not read the Turnstile keys" >&2; exit 1; }
wrangler deploy -c "$config" --secrets-file "$secrets"

echo "Deployed. Open https://$host/login and sign in once, then point hosted clients at"
echo "https://$host/mcp under the server name threadwrangler."
