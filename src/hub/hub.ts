// The local hub: the shared rules (@status-hub/rules) over files, with Home's "start a workstream"
// desk and the OpenCode session probe.
import { type HubOptions, Hub as HubRules, type SessionProbe, type Waker } from "@status-hub/rules"
import type { Store } from "../store/store.ts"
import { Desk } from "./desk.ts"

export type { Change, HubOptions } from "@status-hub/rules"

export class Hub extends HubRules<Desk> {
  constructor(store: Store, wake: Waker, options: HubOptions = {}) {
    const probe: SessionProbe =
      options.probe ?? (async () => ({ title: "", directory: "", status: "unknown" }))
    const desk = (deps: Parameters<ConstructorParameters<typeof HubRules<Desk>>[2]>[0]) =>
      new Desk({ ...deps, root: store.root, wake, probe })
    super(store, wake, desk, options)
  }
}
