// The local hub: the shared rules (@status-hub/rules) over files, with Home's "start a workstream"
// desk and the OpenCode session probe.
import { type HubOptions, Hub as HubRules, type Waker } from "@status-hub/rules"
import type { Store } from "../store/store.ts"
import { Desk } from "./desk.ts"
import type { SessionProbe } from "./sessions.ts"

export type { Change, HubOptions } from "@status-hub/rules"

export class Hub extends HubRules<Desk> {
  constructor(
    store: Store,
    wake: Waker,
    // `probe` says whether OpenCode still knows a session, for the To picker.
    options: HubOptions & { probe?: SessionProbe } = {},
  ) {
    const probe = options.probe ?? (async () => ({ title: "", directory: "", status: "unknown" }))
    const desk = (deps: Parameters<ConstructorParameters<typeof HubRules<Desk>>[2]>[0]) =>
      new Desk({ ...deps, root: store.root, wake, probe: probe as SessionProbe })
    super(store, wake, desk, options)
  }
}
