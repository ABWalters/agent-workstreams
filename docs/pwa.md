# Home-screen app (PWA) on iPhone

What Threadwrangler does so it installs from Safari ("Add to Home Screen"), what iOS needs, and a plan
for push notifications. Checked against Apple and WebKit documentation in December 2026. Nothing
here has been tried on a real iPhone yet (see "Try it on the phone").

## What iOS needs today

| Need                              | Status                             | Notes                                                                                                                                                                                    |
| --------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest                          | Done                               | `public/manifest.webmanifest`: name, `display: standalone`, icons, colours.                                                                                                              |
| Home-screen icon                  | Done                               | `apple-touch-icon` (180 px, opaque, full bleed: iOS fills transparency with black).                                                                                                      |
| Standalone mode                   | Done                               | iOS 26 opens every Home Screen site as a web app unless the user switches "Open as Web App" off. Older iOS needs the manifest `display` or `apple-mobile-web-app-capable`; both are set. |
| `viewport-fit=cover` + safe areas | Done                               | The page runs edge to edge; the top bar, Home, the reply box and the page edges pad with `env(safe-area-inset-*)`.                                                                       |
| Theme colour                      | Done                               | White, to match the page. In standalone mode iOS draws the status bar from the page itself (`apple-mobile-web-app-status-bar-style: default`).                                           |
| Input font size                   | Done                               | Form fields are 16 px on touch screens; below that, iOS zooms the page on focus.                                                                                                         |
| Service worker                    | Done                               | Optional on iOS. Ours caches the app shell and an offline page only (see below).                                                                                                         |
| HTTPS                             | **Needed for the worker and push** | Service workers and Web Push need a secure origin. Plain `http://<ip>` works for browsing and for "Add to Home Screen", but not for either.                                              |

### The service worker

`public/sw.js` does two things and nothing else:

- A page navigation goes to the network. If the server is unreachable, the cached `offline.html` shows.
  A stopped server behind a live HTTPS proxy answers 502, 503 or 504 rather than failing, so those
  count as unreachable too. The gateway error is never shown or cached.
- Built files under `/assets/` (named by content hash) are cached and served first.

It ignores `/api`, `/events` (the live-update stream) and `/mcp`, and it never stores a page, so
the phone can never show stale thread data. The server serves `sw.js`, the HTML and the manifest
with `Cache-Control: no-cache` so a new build replaces the old shell on the next open.

iOS limits to know: the worker is stopped whenever iOS likes and restarts on the next event, so it
keeps no state in memory; storage for an installed web app is not subject to Safari's 7-day
script-storage cap, but the user can clear it, so everything cached must be rebuildable (it is).
A web app opened from the Home Screen has its own storage, separate from Safari: signing in or
caching in Safari does not carry over.

### HTTPS on a private network

Run the server on loopback and put an HTTPS reverse proxy in front of it, reachable only on your
private network. It must serve a real certificate (iOS refuses a service worker on a self-signed
one) and forward to `http://127.0.0.1:8780`. A certificate for a name also puts that name in the
public certificate log.

The proxy forwards the request with the proxy's name as `Host` (no port) and the page sends
`Origin: https://<name>`. The server's guard compares host names only, so add the name:

```sh
THREADWRANGLER_ALLOWED_HOSTS=<private-name>
THREADWRANGLER_PUBLIC_URL=https://<private-name>   # so tool results link to it
```

`test/pwa.test.ts` covers this: a page, a read and a JSON write pass with that Host and Origin; any
other name gets `403` naming `THREADWRANGLER_ALLOWED_HOSTS`. Do not expose the server on the public internet: there is no sign-in.

### Touch

- Controls keep their design size; on touch screens each gets a 44 px hit area drawn around it
  (`theme.css`, `@media (pointer: coarse)`). Links that are not buttons opt in with the `hit`
  class or are 44 px tall.
- The comment "+" on a block appears on hover on a desktop; on touch it is always shown (dimmed).
- Known gap: the "Comment / Quote in reply" menu for selected text opens on `mouseup`. On iOS the
  native selection callout may cover or replace it. The "+" is the touch route to a comment.
- On a phone-width page the Needs-you sliver sits in the right margin (10 px wide, 3 px from the edge).

## Web Push for "needs you" (plan, not built)

### What iOS allows

- Only for an installed Home Screen web app (iOS 16.4 and later), not for a tab in Safari.
- Permission must be requested from a tap (`Notification.requestPermission()` and
  `pushManager.subscribe()` called inside the tap handler).
- Standard Push API with VAPID keys. Delivery goes through Apple's push service
  (`*.push.apple.com`); no Apple developer account is needed.
- Every push must show a notification at once (no silent push). If the worker receives a push
  and shows nothing, Safari revokes the permission.
- The Badging API works in the installed app: `navigator.setAppBadge(n)` from the page or the
  worker; the user's notification settings for the app decide whether it shows.
- The device needs HTTPS and a route to the server only when the user opens the app. Delivery is
  from the server _to Apple_, so the server needs outbound internet; the phone does not need the VPN.

### Design

1. **Keys.** On first start the server makes a VAPID key pair and saves it in the data root
   (`push/vapid.json`, mode 0600). The public key is served at `GET /api/push/key`.
2. **Subscribe.** A "Notify me" button (Home, shown only when installed and push is supported)
   asks permission, subscribes with the public key, and sends the subscription to
   `POST /api/push/subscriptions`. The server stores it in `push/subscriptions.json` keyed by
   endpoint. `DELETE` removes it, and the server drops any subscription that Apple answers with
   `404` or `410`.
3. **Send.** The server already knows when a thread's turn changes to the user (`turn.ts`,
   "needs you"). On that change only, it sends one push per subscription: title is the
   thread title, body the first open question or the latest note, `data.url` is
   `/thread/<id>`, `tag` is the thread id (a newer push for the same thread replaces the
   old one), and the payload carries the current "needs you" count. No push when the page is
   open and focused, which the worker checks with `clients.matchAll`.
4. **Receive.** `sw.js` gains a `push` handler (always calls `showNotification`, sets the
   badge from the count) and a `notificationclick` handler (focus an open window and
   navigate it, else `openWindow(url)`).
5. **Clear.** The page clears the badge when the count reaches zero.

### Size and risks

- Size: about 300 lines plus tests. One dependency (`web-push`, or hand-written VAPID with
  `node:crypto`, about 120 lines more); the library is the safer choice for payload encryption.
  Storage is two small JSON files.
- The VAPID private key and the subscriptions are secrets: keep them out of logs, the repo and
  `/api` responses. Subscription endpoints are capabilities to notify the phone.
- No sign-in: anyone who can reach `POST /api/push/subscriptions` can add a device. Acceptable on a
  private network; add the sign-in first if the server is ever exposed more widely.
- Notification text leaves the machine through Apple's service (encrypted to the device, but
  Apple relays it). Keep bodies short and free of secrets; an option can send only "N need you".
- A revoked permission, a deleted app or an iOS update can silently end delivery; the
  "Notify me" button must show the real state each time Home opens.
- The worker can be killed at any time, so handlers keep no state in memory.
- Testing needs a real phone; unit tests can cover subscription storage, the turn-change
  trigger and payload building with a fake sender.

## Try it on the phone

1. Put the server behind HTTPS (above), add the name to `THREADWRANGLER_ALLOWED_HOSTS`, and open the
   `https://` address in Safari. Plain `http://` also installs, but with no offline page.
2. Share, then "Add to Home Screen". Check the icon is the orb and the name is "Status".
3. Open it from the Home Screen: no Safari bar, the top bar sits below the notch, and the reply
   box clears the home indicator.
4. Tap the reply box: the page must not zoom. Send a reply and watch the Sent card.
5. Open a page, tap the "+" beside a block, and add a comment. Tap the Needs-you sliver and the Activity dot.
6. Turn on airplane mode and reopen the app: the offline page shows; turn it off and tap
   "Try again".
