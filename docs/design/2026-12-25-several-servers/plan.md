# Several servers in the iOS app: what it takes

Read from `origin/main` at a017fbd. Nothing here is built.

## What the source does today

| Area | Today | With several servers |
| :--- | :--- | :--- |
| Connection | `app/_layout.tsx` holds one hub. `HubProvider` is keyed by its origin, so a switch throws the old one away. `useHub()` returns that one everywhere. | Keep one connection for each server alive above the router. Screens about one thread get that thread's server. Home gets a merged view. |
| Saved list | `logic/hubs.ts` saves origin and kind, keeps the last 5 and marks one as open. | Save id, name, origin, kind and whether it is on. Drop the limit of 5 (it would silently remove a server). |
| Thread ids | `slugify(title)`, unique on one hub only. | Two servers can both hold `release-notes`. Use server and id together for routes, selection, list keys, queue, tray and orb colours. |
| Session ids | Used alone in the filter. | Same rule: pair them with the server. |
| Home | `createHome` reads one hub. The hub sends its threads already sorted. | One `createHome` for each server, then a merge in `packages/core`: groups, counts, feed, activity, snoozed and archived. The server's sort key is not sent, so sort on a time the response has, or add the key. |
| Previous, next | `createQueuePlace` uses thread ids from one list. | Feed it the merged list with paired ids. Skip servers that cannot be reached. |
| Drafts and sends | Storage keys already start with the origin. Unsent batches are kept and retried. | Works for each server. The one snackbar must read every server's tray. |
| Sign-in | `sessionFor(origin)` keeps tokens apart and sends them only to their own origin. | Keep as it is. An ended sign-in becomes that server's state, not a full-screen page. |
| Too old a hub | `Gate` replaces the whole app with "Update your hub". | Becomes that server's state too. |

## Links and notifications

- `threadwrangler://thread/<id>` names no server. Add a form with a server id. For an old link, open
  the only match; if several servers have that thread, ask.
- A push carries `{ ref }`, an HMAC salted by each hub. The app cannot tell who sent it. Add a server
  id to the data. For an older server, ask each reachable server for the reference.
- The title is always "Threadwrangler". Send the name you chose when the phone registers its
  token, so the server can use it as the title. The name then passes through Expo and Apple.
- A server needs a stable id of its own, given by the server. The address alone fails when one server
  is reached at two addresses: its threads would appear twice.
- Opening another server unregisters the old one from pushes. That must stop. One phone token can be
  registered with several servers.
- On removal, `unregister` is best effort. If the server is offline it goes on notifying. Keep a small
  list of "still to unregister" and retry it. If it never comes back, the notifications continue.
- The 30-minute limit and "not while you use the app" live on each hub. The app must report that it
  is active to all of them. Two servers can still buzz close together.

## Settings

Quiet hours, pause, notification kinds, tidy up, languages and the OpenAI key are stored on each hub.
The mocks make quiet hours and pause one setting that the app writes to every server. An offline server
gets it when it is back; if two differ, the app shows that and asks. The rest stays on the server's page.

## Offline and signed out

- Home keeps the last reading only in memory today. To show an offline server after a restart, save the
  last Home reading for each server on the device.
- Thread pages are not saved, so an offline page opens only if it is already loaded. Next skips it.
- Retry each server on its own timer, and pause them all in the background: each server is one live
  stream. One slow server must never hold back the others.
- Signed out: hide that server's threads and its saved Home. Keep drafts and unsent answers.
- When all offline servers are private-network ones, say "Is your tailnet on?". Otherwise say "Check the
  network". The app cannot see whether the tailnet is on; this is a guess.

## A hosted server

It has no Start, dictation, picture attachments, notifications or settings in the app yet. Hide each
one by server, not for the whole app: today `hub.hosted` hides Start and the filter everywhere.

## The word "server"

Change what people read: app screens, web text, errors and `docs/user`. Keep code names and the wire
format as they are at first. A rename of `HubProvider` and friends can be its own change.

## Order

1. "Server" in all visible text.
2. Paired ids and one connection for each server, still showing one.
3. The merged Home, card names, filter, previous and next.
4. Settings: add, name, remove, and each server's state.
5. Server id and name in pushes and links, and the retried unregister. This needs a server update.
6. iPad check, `docs/user`, and the board in `docs/design/`.

Steps 2 and 3 are the large ones. Steps 1 and 4 must not ship as "add keeps the others" before 3.
