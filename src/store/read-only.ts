// A store that cannot write, so reading beside a running hub changes nothing.
import { join } from "node:path"
import { readJsonFile } from "../settings/file.ts"
import { Store } from "./store.ts"

const refuse = (): never => {
  throw new Error("this store is read-only")
}

export class ReadOnlyStore extends Store {
  override removeThread = refuse
  override writePage = refuse
  override writeBlock = refuse
  override removeBlock = refuse
  override writeArchive = refuse
  override appendEvent = refuse
  override removeEvents = refuse
  override writeBatch = refuse
  override uploadAsset = refuse
  override htmlAsset = refuse
  override importAsset = refuse
  override saveReads = refuse

  override tidyStartedAt(now: number): number {
    return readJsonFile<{ startedAt: number }>(join(this.root, "tidy.json")).startedAt ?? now
  }
}
