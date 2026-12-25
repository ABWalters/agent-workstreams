#!/usr/bin/env sh
# Runs alchemy with the Cloudflare credentials it needs. Without CI=true, Alchemy ignores
# CLOUDFLARE_API_TOKEN and uses its stored profile, so this script sets CI=true itself.
set -eu

missing=""
[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] || missing="$missing CLOUDFLARE_ACCOUNT_ID"
[ -n "${CLOUDFLARE_API_TOKEN:-}" ] || missing="$missing CLOUDFLARE_API_TOKEN"
if [ -n "$missing" ]; then
  echo "deploy: missing$missing. Set them; see infra/cloudflare/README.md." >&2
  exit 1
fi

export CI=true
exec alchemy "$@"
