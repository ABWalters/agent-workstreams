// What the app keeps about servers: the saved list in the keychain (no Face ID and no prompt), and
// what belongs to the device rather than to one server.
import { parseServers, type SavedServer, type StoragePort } from "@threadwrangler/core"
import * as SecureStore from "expo-secure-store"
import Storage from "expo-sqlite/kv-store"
import { parseHubAddress } from "../logic/links.ts"
import { OFFICIAL } from "./official.ts"

const LIST = "hubs"
// Where an app with one server kept the address of the open one.
const OPEN = "hub-address"

export async function loadServers(): Promise<SavedServer[]> {
  const list = parseServers(await SecureStore.getItemAsync(LIST), OFFICIAL)
  const open = parseHubAddress((await SecureStore.getItemAsync(OPEN)) ?? "")
  if (!open || list.some((s) => s.origin === open)) return list
  // An address saved before the list existed could only have been a local server.
  return [...list, ...parseServers(JSON.stringify([{ origin: open, hosted: false }]), OFFICIAL)]
}

export async function saveServers(list: SavedServer[]): Promise<void> {
  await SecureStore.setItemAsync(LIST, JSON.stringify(list))
  // Read once, into the list above; a removed server must not come back through it.
  await SecureStore.deleteItemAsync(OPEN)
}

export const deviceStorage: StoragePort = {
  get: (name) => Storage.getItemSync(name),
  set: (name, value) => Storage.setItemSync(name, value),
}

// Everything kept for one server on this device: its drafts, unsent answers and last reading.
export function forgetServer(origin: string): void {
  for (const key of Storage.getAllKeysSync()) {
    if (key.startsWith(`${origin} `)) Storage.removeItemSync(key)
  }
}
