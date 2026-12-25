# Rename to Threadwrangler and "threads"

Status: done. The code and both cut-overs have run. The cut-over scripts and the data-move script
were removed afterwards, as the last step below says.

## What changes

- The product, packages (`@threadwrangler/*`), service, data folder, env vars (`THREADWRANGLER_*`),
  Worker and link scheme are all `threadwrangler`. The MCP server name is `threadwrangler` for both
  modes; only the URL differs, so one client config reaches one mode.
- A workstream is a **thread**: `create_thread`, `list_threads` and the other tools, the `thread`
  argument, the `threads` and `thread-cleanup` skills, `/thread/<id>`, `/api/threads/...`.
- A comment with its replies is a **comment**: `reply_to_comment({thread, comment, text})`,
  `replyTo` on a user's reply, `openComments`.
- No compatibility shims. Records under `docs/design`, `docs/decisions` and older plans keep the
  old words.

Not renamed: the Expo **slug** stays `workstreams`. Expo ties it to the project id and
[it cannot be changed](https://github.com/expo/fyi/blob/main/eas-project-id.md). Changing it means a
new EAS project, with a new update URL, push tokens and credential setup.

## What breaks

- Every client config naming the old server, and every running agent session: the old tool names
  are gone. Restart or reload sessions after the config change.
- `answers` subscriptions (OpenCode automations, Claude Code subscriptions) name the old server and
  take the `workstream` argument. They never fire again. Delete them; agents subscribe again. Until
  then the local hub's direct wake still reaches OpenCode sessions.
- Old `/w/<id>` bookmarks and links in old chats, `workstreams://` links.
- Unsent drafts and view state in browsers and the app (stored under new keys). The app keeps the
  hub's address.
- The installed iOS build: the new scheme changes the native fingerprint, so it gets no more
  updates and cannot talk to the new hub. A new TestFlight build is needed. Expo Go gets the new
  code on merge, so cut the local hub over right after merging.
- The hosted hub starts empty: new URL, new Durable Object and auth database. Sign in again and
  approve each agent again. The old Worker and its data stay until you delete them.

## Cut-over

Before merging:

- [ ] Send or discard unsent drafts. Let held sends finish. Note which agents are mid-task.
- [ ] `gh variable set THREADWRANGLER_BUNDLE_ID --body "$(gh variable get WORKSTREAMS_BUNDLE_ID)"`
- [ ] You: in `apps/ios`, `eas env:set --environment <development, production> --visibility
      plaintext --name THREADWRANGLER_BUNDLE_ID --value <bundle id>` (needs `eas login`). Without
      it the build takes the placeholder bundle id.

Local hub, right after merging:

- [ ] In the service's checkout: `git pull --ff-only && scripts/cutover-local.sh`. It backs up the
      data to `~/.local/share/status-hub.backup-*.tar.gz`, copies it to the new folder in the new
      shape, moves the env file and unit, and starts `threadwrangler.service`.
- [ ] Update each client: server name `threadwrangler`. Deploy the host overlay for OpenCode and
      remove any hand-added `status-hub` or `threadwrangler-cloud` entry
      (`claude mcp remove threadwrangler-cloud`, then add `threadwrangler`).
- [ ] Delete old event automations. Reload running sessions.

Hosted hub:

- [ ] You: `scripts/cutover-hosted.sh` in a terminal. It asks for the workers.dev subdomain, your
      sign-in address (`OWNER_EMAIL`) and the sender address (`EMAIL_FROM`). It reuses the Turnstile
      widget (adding the new hostname), makes a new `BETTER_AUTH_SECRET`, and creates the
      `threadwrangler-auth` database. No secret is printed.
- [ ] You, once happy: `wrangler delete --name status-hub` and
      `wrangler d1 delete status-hub-auth`. This removes the old hosted data for good.

iOS:

- [ ] You: `eas build --platform ios --profile production`, then `eas submit`. Install from
      TestFlight and turn notifications on again if asked.

Afterwards (done): `scripts/move-data.ts`, its test and both cut-over scripts were removed. Still
to do by hand: delete the `WORKSTREAMS_BUNDLE_ID` variables.

## Roll back the local hub

The old data, env file and unit are untouched. Stop and disable `threadwrangler.service`, check out
the last commit before the rename, `pnpm install && pnpm build`, then
`systemctl --user enable --now status-hub`. Anything written after the cut-over stays only in the
new folder.
