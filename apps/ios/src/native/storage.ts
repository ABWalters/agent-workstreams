// The hub addresses, kept in the keychain. No Face ID and no prompt.
import * as SecureStore from "expo-secure-store"
import { parseHubs, remember, type SavedHub } from "../logic/hubs.ts"
import { parseHubAddress } from "../logic/links.ts"

const KEY = "hub-address"
const KNOWN = "hubs"

export const knownHubs = async () => parseHubs(await SecureStore.getItemAsync(KNOWN))

export async function loadHub(): Promise<SavedHub | null> {
  const origin = parseHubAddress((await SecureStore.getItemAsync(KEY)) ?? "")
  if (!origin) return null
  // An address saved before the list existed could only have been a local hub.
  return (await knownHubs()).find((h) => h.origin === origin) ?? { origin, hosted: false }
}

export async function saveHub(hub: SavedHub): Promise<void> {
  await SecureStore.setItemAsync(KNOWN, JSON.stringify(remember(await knownHubs(), hub)))
  await SecureStore.setItemAsync(KEY, hub.origin)
}

export const forgetHub = () => SecureStore.deleteItemAsync(KEY)
