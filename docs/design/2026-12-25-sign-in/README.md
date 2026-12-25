# Signing in to a hub

Three flows ([board](board.html); the [prototype](prototype.html) works in a browser): 1, an
emailed code; 2, a code the first time and then a passkey; 3, all screens native.

**Chosen: flow 2, in two steps.** The first step (styled pages, codes and the app's screens) is
built. Passkeys follow, with the Sign-ins page.

- The official hub is the default and its address is never shown; your own hub is secondary.
- The hub's sign-in and consent pages are HTML. Choosing a hub, settings and signing out are native.
- The iOS app is asked for consent like any client, although the board suggests skipping it.

Left out of the first step: passkeys, the Sign-ins page and its settings row, the "connected" page
and the web viewer's "sign-in ended" bar.

[`shots/`](shots) shows the built screens: hub pages from a local Worker, app screens rendered with
react-native-web with invented data (not yet seen on a device).

![First run](g1.png)
![The hub's pages](g2.png)
