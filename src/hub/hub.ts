// The local hub: the shared rules (@threadwrangler/rules) over files, with Home's "start a thread"
// desk and the OpenCode session probe.
import { existsSync } from "node:fs"
import { join } from "node:path"
import type { FileDetail, FileEntry, FileKind } from "@threadwrangler/contract"
import { liveEvents } from "@threadwrangler/pages/view"
import {
  HubError,
  type HubOptions,
  Hub as HubRules,
  notFound,
  pathProblem,
  type SessionProbe,
  type Waker,
} from "@threadwrangler/rules"
import type { Store } from "../store/store.ts"
import { Desk } from "./desk.ts"
import { repoRoot } from "./file-read.ts"
import { Files, listedPath } from "./files.ts"

export type { Change, HubOptions } from "@threadwrangler/rules"

export class Hub extends HubRules<Desk> {
  // Files the agent attached.
  private readonly attached: Files

  constructor(store: Store, wake: Waker, options: HubOptions = {}) {
    const probe: SessionProbe =
      options.probe ?? (async () => ({ title: "", directory: "", status: "unknown" }))
    const desk = (deps: Parameters<ConstructorParameters<typeof HubRules<Desk>>[2]>[0]) =>
      new Desk({ ...deps, root: store.root, wake, probe })
    const files = new Files(store, options.now ?? (() => new Date()))
    super(store, wake, desk, { ...options, files })
    this.attached = files
  }

  // Attaches a file from the owning session's repo, or takes it off the list.
  async attachFile(
    id: string,
    input: { path: string; kind?: FileKind; remove?: boolean },
  ): Promise<FileEntry | null> {
    const page = this.page(id)
    const path = listedPath(input.path)
    let entry: FileEntry | null = null
    if (input.remove) {
      if (!this.attached.remove(id, path)) throw notFound(`attached file "${path}" in ${id}`)
    } else {
      if (!page.owner) {
        throw new HubError("This thread has no owning session, so it has no repo to read.")
      }
      const root = await this.repoOfOwner(page.owner)
      if (!root) {
        throw new HubError("The owning session's folder is unknown or is not in a git repo.")
      }
      entry = this.attached.attach(id, root, input.path, input.kind)
    }
    if (this.shelf.agentWrote(page)) this.store.writePage(page)
    // A file is not news: Home stays as it is and nothing is pushed.
    this.changed(id, undefined, undefined, false, true)
    return entry
  }

  // Paths the blocks write that are files of the repo but not attached: they would not open.
  async unattached(id: string, blocks: string[]): Promise<string[]> {
    const page = this.page(id)
    const root = page.owner ? await this.repoOfOwner(page.owner) : null
    if (!root) return []
    const attached = new Set(this.attached.list(id).map((f) => f.path))
    const written = new Set(blocks.join("\n").match(/(?<![\w/.:-])[\w-][\w./-]*\.[A-Za-z0-9]+/g))
    const loose = [...written].filter(
      (path) => !attached.has(path) && !pathProblem(path) && existsSync(join(root, path)),
    )
    return loose
      .slice(0, 5)
      .map((path) => `${path} is not attached, so it does not open: attach_file adds it.`)
  }

  private async repoOfOwner(owner: string): Promise<string | null> {
    const info = await this.sessionInfoOf(owner)
    return info ? repoRoot(info.directory) : null
  }

  markFileRead(id: string, file: string, version: number): void {
    this.page(id)
    this.attached.markRead(id, file, version)
    this.changed(id, undefined, undefined, false, true)
  }

  fileRaw(id: string, file: string) {
    this.page(id)
    return this.attached.raw(id, file)
  }

  file(id: string, file: string): FileDetail {
    const page = this.page(id)
    this.refreshFiles(page)
    const events = liveEvents(this.placesOf(page), this.store.readEvents(id))
    return this.attached.detail(id, file, events)
  }
}
