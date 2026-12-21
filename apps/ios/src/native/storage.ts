// The hub address, kept in the keychain. No Face ID and no prompt.
import * as SecureStore from "expo-secure-store"
import { parseHubAddress } from "../logic/links.ts"

const KEY = "hub-address"

export async function loadHub(): Promise<string | null> {
  return parseHubAddress((await SecureStore.getItemAsync(KEY)) ?? "")
}

export const saveHub = (origin: string) => SecureStore.setItemAsync(KEY, origin)

export const forgetHub = () => SecureStore.deleteItemAsync(KEY)
