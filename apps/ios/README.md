# Threadwrangler for iOS

The server's app for iPhone and iPad. It is native: Home, filter, snooze and archive, activity,
starting a thread, settings and a thread's page, all driven by the shared
[core](../../packages/core). The page keeps your answers, comments and drafts, and the composer under
it sends them, with pictures, dictation, Undo and Retry, over a saved outbox. A link to anything
else of the server opens the native screen; other links open in the browser. Settings (⋯ → Settings)
holds quiet times, notifications, voice and agent timings. iOS asks for notification permission only
when you turn notifications on there. They are off until then on the device. Also haptics, push
notices and `threadwrangler://thread/<id>` links (or `thread/<server id>/<id>`). It is its own package: the server's install, build and
`mise run ci` never touch it. It runs in Expo Go (no Apple account) or as your own build through
TestFlight.

Turning **Native page** off in Settings shows the server's web page in a web view instead. That
fallback goes later ([plan](../../docs/plans/2026-12-24-native-page.md)).

## A hosted server

A build can name an **official server**: then the first screen is just **Sign in**, with no address to
type, and **Use my own server** below it. Without one the app asks for an address. Either way it sees
whether the server is [hosted](../cloudflare/README.md): the server's own pages open in the system's
sign-in browser, you enter the emailed code, and the app opens. The tokens stay in this device's
keychain, for at most 90 days (14 without use). Settings → **Add a server** keeps the others, and
Home shows them together; **Sign out**, on a server’s page, ends its sign-in.

The official address is `EXPO_PUBLIC_HUB_URL`, from your shell or the EAS environment, never the
repo. It is inlined into the JavaScript, so setting it needs no new build. For published updates
and builds, set it in each environment:

```bash
for env in development preview production; do
  tools/eas/node_modules/.bin/eas env:set --environment $env --visibility plaintext \
    --name EXPO_PUBLIC_HUB_URL --value https://hub.example.com
done
```

Not on a hosted server yet, so the app hides them: Start a thread, dictation, attaching pictures,
notifications, quiet times and voice settings, and the web page view.

An older server gets an "Update your server" screen.

## On an iPhone or iPad with Expo Go

Install Expo Go from the App Store. It runs
[one Expo SDK at a time](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/): this app
is on SDK 58, so it stops opening once the store version moves on, until the app is upgraded.

You need a free Expo account, and the server reachable from the phone over **https** (with that host
name in `THREADWRANGLER_ALLOWED_HOSTS`). Sign in to the same account in Expo Go. On first launch, sign in
or type your server's address.

What differs from your own build:

- On the native page, selecting words offers no **Comment** or **Quote in reply**: Expo Go lacks the
  native part ([patched](patches) `react-native-uitextview`).
- `threadwrangler://thread/<id>` links do not open: the scheme belongs to your own build.
- The icon, name and permission prompts are Expo Go's.
- Push notices would arrive as Expo Go's and need `EAS_PROJECT_ID`. Not tried. Without the id,
  turning them on reports an error.

Nothing here has been tried on a real iPhone or iPad yet.

### Now, from a computer running Linux

```bash
cd apps/ios
pnpm install --frozen-lockfile --ignore-scripts
npx expo login        # once, the same account as in Expo Go
REACT_NATIVE_PACKAGER_HOSTNAME=<computer's private network IP> pnpm start
```

Over a VPN, use the address the computer has on it. Scan the QR code with the Camera app; port 8081
must be open to the phone. On the same LAN, plain `pnpm start` will do; otherwise try
`pnpm start --tunnel`. This works only while the command runs.

### After each merge to main

[`expo-update.yml`](../../.github/workflows/expo-update.yml) publishes an
[Expo Update](https://docs.expo.dev/eas-update/introduction/) when the app or the shared code changes
on `main`. Expo Go then opens it without your computer. It only opens projects
[you own, or your organisation does](https://expo.dev/changelog/expo-go-loading-changes-may-2026).
Set it up once:

1. Create the project and note the id it prints:

   ```bash
   cd apps/ios
   pnpm install --frozen-lockfile --ignore-scripts && (cd tools/eas && pnpm install --frozen-lockfile --ignore-scripts)
   tools/eas/node_modules/.bin/eas login
   tools/eas/node_modules/.bin/eas init    # prefix EAS_OWNER=<organisation> if it is not your own account
   ```

   It may say it cannot write to the TypeScript config. That is expected.
2. Create a token for a
   [robot user](https://docs.expo.dev/accounts/programmatic-access/#robot-users-and-access-tokens)
   with the Developer role, not your own token. A robot cannot sign in or own projects, and its token
   can be revoked on its own. Developer can publish updates; it can also build and manage credentials,
   so still treat the token as sensitive.
3. In the GitHub repository:
   - under Settings → Environments, create `expo`, limit its deployment branches to `main`, and add
     the secret `EXPO_TOKEN` to that environment, not to the repository;
   - under Settings → Secrets and variables → Actions, add the variable `EAS_PROJECT_ID` (the id),
     and `EAS_OWNER` only if the project belongs to an organisation.
4. Make sure Actions are enabled (Settings → Actions → General).
5. Run it once: Actions → expo-update → Run workflow, on `main`.
6. Make a QR code by opening this address, with your id:
   `https://qr.expo.dev/eas-update?projectId=<id>&runtimeVersion=exposdk:58.0.0&channel=expo-go`.
   Scan it with the iPhone or iPad's Camera app. The same link loads the newest update every time
   you open it again.

Without the token or the id the workflow publishes nothing and says so in its log.

To try a branch without touching what `main` publishes, publish it to a channel of its own. From
`apps/ios`, with `EAS_PROJECT_ID` and `THREADWRANGLER_EXPO_GO=1` set, then use that channel in the
QR address above:

```bash
npx expo export --platform ios --clear
tools/eas/node_modules/.bin/eas update --channel native --platform ios --environment preview \
  --skip-bundler --input-dir dist
```

## Before a TestFlight build

For internal testing only; each build expires after 90 days.

- An Expo account and a paid Apple Developer account.
- The server reachable from the phone over **https**, with that host name in
  `THREADWRANGLER_ALLOWED_HOSTS`, and a server version that includes the push routes.

## Set up TestFlight once (Linux)

```bash
cd apps/ios
pnpm install --frozen-lockfile --ignore-scripts && (cd tools/eas && pnpm install --frozen-lockfile --ignore-scripts)
tools/eas/node_modules/.bin/eas login

# Yours, never committed. The bundle id defaults to the placeholder com.example.threadwrangler.
export THREADWRANGLER_BUNDLE_ID=com.yourname.threadwrangler
export EAS_OWNER=your-expo-account        # only if the project is not under your own account

tools/eas/node_modules/.bin/eas init
```

The config is a TypeScript file, so `eas init` cannot write to it. Copy the project id it prints:

```bash
export EAS_PROJECT_ID=the-id-it-printed
```

Cloud builds do not see your shell, so store the same values with the project:

```bash
for env in development production; do
  tools/eas/node_modules/.bin/eas env:set --environment $env --visibility plaintext \
    --name THREADWRANGLER_BUNDLE_ID --value "$THREADWRANGLER_BUNDLE_ID"
  tools/eas/node_modules/.bin/eas env:set --environment $env --visibility plaintext \
    --name EAS_PROJECT_ID --value "$EAS_PROJECT_ID"
done
# If you set EAS_OWNER, store it the same way.
```

Keep the `export` lines around (for example in an untracked `.env.sh`) for later commands.

## TestFlight

```bash
tools/eas/node_modules/.bin/eas build --platform ios --profile production
tools/eas/node_modules/.bin/eas submit --platform ios --profile production --latest
```

The first build asks for your Apple sign-in and creates the certificate, profile and push key:
say yes to push notifications. The first submit creates the app in App Store Connect. There, add
yourself to an internal TestFlight group, then install it with the TestFlight app. On first launch,
type the server's address.

## Ship a change

A change to JavaScript only (nothing native) reaches installed builds without a new build. After a
merge to `main`, `expo-update.yml` publishes it to the `production` channel once the repository
variable `THREADWRANGLER_BUNDLE_ID` is set to the same id as the build. By hand:

```bash
tools/eas/node_modules/.bin/eas update --channel production --environment production --message "..."
```

The runtime version is a fingerprint of the native code, so an update never lands on a build it
does not fit; a native change needs `build` and `submit` again. Until the new build is installed,
the old one gets **no** updates at all, JavaScript ones included. Changes to the web app need
neither: they ship with the server.

## Compile check

A simulator build compiles the native code without Apple credentials or a submission. It counts
against your EAS build allowance:

```bash
tools/eas/node_modules/.bin/eas build --platform ios --profile simulator
```

## Development build

```bash
tools/eas/node_modules/.bin/eas device:create    # register the phone or iPad
tools/eas/node_modules/.bin/eas build --platform ios --profile development
pnpm start:dev-client                    # then open the installed build
```

## Checks

```bash
mise run ios            # from the repo root: install, typecheck, test
pnpm run doctor         # here: expo-doctor; see below
pnpm bundle             # here: bundles the JavaScript for iOS, no account needed
```

`expo-doctor` passes. EAS CLI is not an app dependency: it is pinned in
[`tools/eas`](tools/eas), with its own lockfile, so the publish job runs only what that lockfile names.
Install it once before the `eas` commands below:

```bash
cd apps/ios/tools/eas
pnpm install --frozen-lockfile --ignore-scripts
```

Then run `tools/eas/node_modules/.bin/eas` from `apps/ios`.

Installs skip package scripts (`--ignore-scripts`); nothing here needs them.

The icon is rendered from `scripts/icon-orbit.svg` by `bun scripts/make-icons.ts`.

## Security

- The publish job holds an Expo token, and what it publishes runs on your phone. It runs only for
  `main`, takes the token from the `expo` environment, runs EAS CLI from the lockfile, installs
  without package scripts and gives the token to the publish step alone. The publish step still
  runs the app's build code and dependencies with the token, so review changes to them.
- The main frame stays on the exact server origin. Other http(s) and mailto links open outside the
  app. Frames can load the server only and can never open the browser.
- Agent-written `Html` frames are sandboxed (`allow-scripts`, opaque origin). iOS still lets any
  frame post to the native message handler, so a message counts only with a random secret handed
  to the main frame after each load. A sandboxed page opened on its own gets no secret.
- The bridge (`packages/contract/src/bridge.ts`, `page.ts`) lets the page play a haptic, register
  for push, describe itself and its drafts to the composer, and add a quote or tap Undo and Retry. None opens a URL or reads the keychain. The
  app's commands are raised in the page as `threadwrangler:command` events, only on the server's origin.
- Microphone and camera are for dictation and pictures you attach; in the web view they are granted
  to the server's host only. There is no Face ID or background mode.
