# Deployment modes

There are two ways to run Threadwrangler. Both are maintained and share their core rules
([decision record](../decisions/2026-12-22-two-deployment-modes.md)).

- **Local:** a server on your own machine, for private use. It has all the
  [features](features.md).
- **Cloudflare:** a hosted Worker behind sign-in, reachable from anywhere. It is **partial**: an
  agent can write a page and you can send back a text reply, but you cannot view the page yet.

## Set up

**Local:** follow the [quickstart](../../README.md#quickstart), then point your agent's MCP client at
`http://127.0.0.1:8780/mcp`. Data is kept in plain files on that machine.

**Cloudflare:** you need a Cloudflare account and a domain set up for Cloudflare email, to send
sign-in codes. Follow [Deploying](../../apps/cloudflare/README.md#deploying), which also covers
running it on your own machine for development.

A hosted server can use your own domain and keep its stored data in the EU. Each account's threads
are kept apart. **Upgrading a server deployed before this:** it looks empty until you run the
[one-time copy](../../infra/cloudflare/README.md#one-time-copy-to-per-account-servers).

**Moving to a hosted server:** you can
[bring your unfinished threads](../../apps/cloudflare/README.md#bring-threads-over-from-a-local-server)
with you.

## Sign-in and security

**Local has no sign-in.** Anyone who can reach the port can read every page, answer for you and
wake agent sessions. Keep it on `localhost` or a private network, and never expose it to the public
internet. To use it from a phone, put an HTTPS proxy on your private network in front of it
([how](../pwa.md#https-on-a-private-network)).

**Cloudflare has one owner.** You sign in with a one-time code sent to your email address; nobody
else can sign up. Agents sign in with OAuth and you approve each one. Only Claude Code, Claude's
MCP connector, Codex and OpenCode are accepted. The
[security notes](../../apps/cloudflare/README.md#security) list the limits and how to sign everyone
out.

## What works where

| Feature                                          | Local                 | Cloudflare                                              |
| :----------------------------------------------- | :-------------------- | :------------------------------------------------------ |
| Sign-in                                          | None                  | Email code, one owner                                   |
| Where data lives                                 | Files on your machine | Your Cloudflare account                                 |
| Agent writes pages                               | Yes                   | Partly: no pictures or live previews                    |
| Agent marks a thread finished, notes, status     | Yes                   | No tools for this yet                                   |
| View a page                                      | Yes                   | No                                                      |
| Home                                             | Yes                   | No                                                      |
| Text reply                                       | Yes                   | Yes, from a plain reply box                             |
| Undo a send                                      | Yes                   | No                                                      |
| Answer questions, tick actions, approve, comment | Yes                   | No                                                      |
| Agent hears your reply                           | Yes                   | Yes, if it is subscribed; else it reads it when it asks |
| Waking an OpenCode session directly              | Yes                   | No, and not planned                                     |
| Nudge, snooze, archive, tidy up                  | Yes                   | No                                                      |
| Notifications and iOS app                        | Yes                   | No                                                      |
| Dictation and settings                           | Yes                   | No                                                      |

The gaps are tracked in the [hosted parity plan](../plans/2026-12-23-hosted-parity.md).
