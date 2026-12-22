// Hermes has no `crypto`; the contract makes ids with crypto.getRandomValues.
import { getRandomValues } from "expo-crypto"

const scope = globalThis as { crypto?: { getRandomValues?: unknown } }
scope.crypto ??= {}
scope.crypto.getRandomValues ??= getRandomValues
