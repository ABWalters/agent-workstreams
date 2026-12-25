// The hub a new install signs in to. From the build's environment, never the repo, and inlined into
// the JavaScript, so it is not part of the native fingerprint. Without it the app asks for a hub.
import { parseHubAddress } from "../logic/links.ts"

export const OFFICIAL = parseHubAddress(process.env.EXPO_PUBLIC_HUB_URL ?? "")
