#!/usr/bin/env bash
# One-off: moves a running `status-hub` user service to `threadwrangler`. Delete after the cut-over.
# Run it from the service's checkout, on the merged main branch. The old data folder, env file and
# unit are left in place, so docs/plans/2026-12-24-threadwrangler-rename.md can roll back.
set -euo pipefail

cd "$(dirname "$0")/.."
units="$HOME/.config/systemd/user"
old_data="$HOME/.local/share/status-hub"
new_data="$HOME/.local/share/threadwrangler"
old_env="$HOME/.config/status-hub/env"
new_env="$HOME/.config/threadwrangler/env"

fail() { echo "cut-over: $*" >&2; exit 1; }
[[ -f scripts/move-data.ts ]] || fail "this checkout does not have the rename"
[[ -f $units/status-hub.service ]] || fail "no status-hub.service to move"
[[ -d $old_data ]] || fail "$old_data does not exist"
[[ ! -e $new_data ]] || fail "$new_data already exists"
[[ ! -e $units/threadwrangler.service ]] || fail "threadwrangler.service already exists"
if grep -qs STATUS_HUB_ROOT "$units/status-hub.service" "$old_env"; then
  fail "a custom STATUS_HUB_ROOT is set; move that folder by hand with scripts/move-data.ts"
fi

setting() { sed -n "s/^Environment=$1=//p" "$units/status-hub.service" | tail -1; }
port="$(setting STATUS_HUB_PORT)"
port="${port:-8780}"
origins=("http://127.0.0.1:$port" "http://localhost:$port")
public="$(setting STATUS_HUB_PUBLIC_URL)"
[[ -z $public ]] || origins+=("$public")

pnpm install --frozen-lockfile --ignore-scripts

systemctl --user disable --now status-hub.service
trap 'echo "cut-over failed; see the rollback steps in the plan" >&2' ERR
bun scripts/move-data.ts "$old_data" "$new_data" "${origins[@]}"

if [[ -f $old_env ]]; then
  install -d -m 700 "$(dirname "$new_env")"
  (umask 077 && sed 's/^STATUS_HUB_/THREADWRANGLER_/' "$old_env" >"$new_env")
fi
sed -e 's/STATUS_HUB_/THREADWRANGLER_/g' -e 's/^Description=.*/Description=threadwrangler/' \
  -e 's#/status-hub/env#/threadwrangler/env#' \
  "$units/status-hub.service" >"$units/threadwrangler.service"

pnpm build
systemctl --user daemon-reload
systemctl --user enable --now threadwrangler.service
curl --fail --silent --retry 10 --retry-connrefused --retry-delay 1 \
  "http://127.0.0.1:$port/api/home" >/dev/null || fail "the new service does not answer"
echo "cut-over: threadwrangler is running on port $port"
