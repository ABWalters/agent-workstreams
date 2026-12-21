# Workstreams for iOS

A thin Expo shell around the hub's web app: a web view plus haptics, push notices and
`workstreams://w/<id>` links. It is its own package: the hub's install, build and `mise run ci`
never touch it. For internal TestFlight only; each build expires after 90 days.

## Before you start

- An Expo account and a paid Apple Developer account.
- The hub reachable from the phone over **https**, with that host name in
  `STATUS_HUB_ALLOWED_HOSTS`, and a hub version that includes the push routes.

## Set up once (Linux)

```bash
cd apps/ios
pnpm install --frozen-lockfile
pnpm dlx eas-cli@latest login

# Yours, never committed. The bundle id defaults to the placeholder com.example.workstreams.
export WORKSTREAMS_BUNDLE_ID=com.yourname.workstreams
export EAS_OWNER=your-expo-account        # only if the project is not under your own account

pnpm dlx eas-cli@latest init
```

The config is a TypeScript file, so `eas init` cannot write to it. Copy the project id it prints:

```bash
export EAS_PROJECT_ID=the-id-it-printed
```

Cloud builds do not see your shell, so store the same values with the project:

```bash
for env in development production; do
  pnpm dlx eas-cli@latest env:set --environment $env --visibility plaintext \
    --name WORKSTREAMS_BUNDLE_ID --value "$WORKSTREAMS_BUNDLE_ID"
  pnpm dlx eas-cli@latest env:set --environment $env --visibility plaintext \
    --name EAS_PROJECT_ID --value "$EAS_PROJECT_ID"
done
# If you set EAS_OWNER, store it the same way.
```

Keep the `export` lines around (for example in an untracked `.env.sh`) for later commands.

## TestFlight

```bash
pnpm dlx eas-cli@latest build --platform ios --profile production
pnpm dlx eas-cli@latest submit --platform ios --profile production --latest
```

The first build asks for your Apple sign-in and creates the certificate, profile and push key:
say yes to push notifications. The first submit creates the app in App Store Connect. There, add
yourself to an internal TestFlight group, then install it with the TestFlight app. On first launch,
type the hub's address.

## Ship a change

A change to JavaScript only (nothing native) reaches installed builds without a new build:

```bash
pnpm dlx eas-cli@latest update --channel production --environment production --message "..."
```

The runtime version is a fingerprint of the native code, so an update never lands on a build it
does not fit; a native change needs `build` and `submit` again. Changes to the web app need
neither: they ship with the hub.

## Development build

```bash
pnpm dlx eas-cli@latest device:create    # register the phone or iPad
pnpm dlx eas-cli@latest build --platform ios --profile development
pnpm start                               # then open the installed build
```

## Checks

```bash
mise run ios            # from the repo root: install, typecheck, test
pnpm doctor             # here: expo-doctor
pnpm bundle             # here: bundles the JavaScript for iOS, no account needed
```

The icon is rendered from `scripts/icon-orbit.svg` by `bun scripts/make-icons.ts`.

## Security

- The main frame stays on the exact hub origin. Other http(s) and mailto links open outside the
  app. Frames can load the hub only and can never open the browser.
- Agent-written `Html` frames are sandboxed (`allow-scripts`, opaque origin). iOS still lets any
  frame post to the native message handler, so a message counts only with a random secret handed
  to the main frame after each load. A sandboxed page opened on its own gets no secret.
- The bridge (`src/shared/bridge.ts`) has three requests: play a haptic, register for push, ask to
  change the hub (confirmed by a native dialog). None opens a URL or reads the keychain.
- Microphone and camera are granted to the hub's host only. There is no Face ID, photo library
  or background mode.
