// Which Durable Object a request goes to. One per account, in the configured jurisdiction; the
// names that are not account ids are here too.
import type { Env } from "./env.ts"

// The single hub from before accounts, outside any jurisdiction. Only the one-time copy reads it.
export const OLD_HUB = "hub"
// Counts sign-in mails, which are asked for before anyone is known.
const SENDS = "sends"

// The jurisdiction is part of an object's identity: changing it reaches different, empty objects.
function hubs(env: Env) {
  return env.HUB_JURISDICTION ? env.HUB.jurisdiction(env.HUB_JURISDICTION) : env.HUB
}

export const hubOf = (env: Env, account: string) => hubs(env).get(hubs(env).idFromName(account))
export const sendsHub = (env: Env) => hubOf(env, SENDS)
export const oldHub = (env: Env) => env.HUB.get(env.HUB.idFromName(OLD_HUB))
