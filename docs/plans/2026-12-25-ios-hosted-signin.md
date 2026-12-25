# iOS sign-in to a hosted hub

Phase 2 of [hosted parity](2026-12-23-hosted-parity.md). The app connects to a hosted hub and signs
in as the owner. A local hub works as before, with no sign-in.

## Design

- **Flow:** OAuth authorization code with PKCE (S256) in an ephemeral system browser session. The
  hub's own pages handle the emailed code, Turnstile and consent. Redirect:
  `threadwrangler://oauth/callback`.
- **Client:** the hub serves the app's client metadata document at `/oauth/app-client.json` and
  answers Better Auth's lookup from memory. Dynamic registration stays off.
- **Scope:** `app offline_access`, audience `<origin>/api`. Only the app's client may ask for it.
  `/api/*` and `/events` take it as a bearer token; `/mcp` refuses it. Agent tokens (`hub`,
  audience `/mcp`) are still refused by the viewer's routes.
- **Lifetimes:** unchanged: 15 minute access tokens, refresh tokens rotate, lapse after 14 idle
  days and end 90 days after sign-in. `revoke-all` ends them.
- **App:** tokens in the keychain, this device only, one set per hub. The token is only ever
  attached to requests for that hub's exact origin. The app remembers hubs; Settings switches
  between them and signs out.
- **Detection:** an address that serves the client document is hosted; any other is local.

## Native code

None added. `expo-web-browser`, `expo-crypto` and `expo-secure-store` are already in the build, so
this ships as an update to the current TestFlight build.

## What hosted still lacks

The app hides these on a hosted hub:

- Start a thread (and the session filter)
- Dictation
- Picture attachments (the hosted API caps a request at 64 KB)
- Push notices, quiet times, voice and agent-timing settings
- The web-page view (it needs a browser session)

Attached files and webhook delivery are also local or not built.
