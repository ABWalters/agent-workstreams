# Security

The local server has **no authentication**. It is built to run on `localhost` or a private network. A
report that it can be used by someone who can already reach the port is expected behaviour, not a
vulnerability.

The hosted mode in `apps/cloudflare` has sign-in, so any way past it is a vulnerability.

Please report anything else (for example a way around the Host or Origin checks, script execution
from stored content, or reading files outside the allowed folders) privately, with
[GitHub private vulnerability reporting](https://github.com/ABWalters/agent-workstreams/security/advisories/new).
Do not open a public issue for it.

## Publishing the iOS app

[`expo-update.yml`](.github/workflows/expo-update.yml) is the only workflow that uses a secret,
`EXPO_TOKEN`. It runs for `main` only, in the `expo` environment, with actions pinned by commit.
Keep the token in that environment, use an Expo robot user with a limited role, and see
[`apps/ios/README.md`](apps/ios/README.md#security).

## Support

This is a personal project maintained on a best-effort basis. Only the latest `main` is supported.
