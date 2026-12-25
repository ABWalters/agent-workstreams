import { afterEach, beforeEach, expect, test } from "bun:test"
import { execFileSync } from "node:child_process"
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { agentResponse } from "@threadwrangler/rules"
import { repoRoot } from "../src/hub/file-read.ts"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen } from "./support.ts"

let base: string
let repo: string
let hub: Hub
const PLAN = "docs/plan.md"

const put = (path: string, content: string | Buffer, root = repo) => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), content)
}

beforeEach(async () => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "threadwrangler-files-")))
  repo = join(base, "repo")
  mkdirSync(repo)
  execFileSync("git", ["init", "-q", repo])
  put(
    PLAN,
    "# Offline packs\n\nOne file per region.\n\n## Order\n\n1. Build the packs\n2. Add the screen\n",
  )
  hub = new Hub(new Store(join(base, "data")), async () => ({ delivered: true }), {
    holdMs: 0,
    sessionInfo: async () => ({ title: "main", directory: join(repo, "docs") }),
  })
  hub.create({ id: "maps", title: "Maps", owner: "ses_main" })
})

afterEach(async () => {
  await hub.flushHeld()
  rmSync(base, { recursive: true, force: true })
})

const attach = (path: string) => hub.attachFile("maps", { path, kind: "plan" })
const only = () => {
  const file = hub.view("maps").files?.[0]
  if (!file) throw new Error("no file")
  return file
}

test("an attached file is listed with its title, without where it is on disk", async () => {
  await attach(PLAN)
  expect(only()).toMatchObject({ path: PLAN, title: "Offline packs", kind: "plan", state: "ok" })
  expect(only().unread).toBe("new")
  expect(JSON.stringify([hub.view("maps"), hub.file("maps", only().id)])).not.toContain(base)
})

test("refuses every way out of the repo, and anything that may hold a secret", async () => {
  put("secret.md", "# outside\n", base)
  put(".env", "A=1\n")
  put(".config/notes.md", "# hidden\n")
  put("notes/credentials.md", "x\n")
  put("ignored.md", "x\n")
  put(".gitignore", "ignored.md\n")
  put("key.md", `-----BEGIN OPENSSH ${"PRIVATE"} KEY-----\n`)
  put("token.txt.md", `ghp_${"a".repeat(36)}\n`)
  put("big.md", "a".repeat(1024 * 1024 + 1))
  put("tool.exe", "MZ")
  put("fake.png", "not a picture")
  put("binary.txt", Buffer.from([0, 1, 2]))
  symlinkSync(join(base, "secret.md"), join(repo, "out.md"))
  symlinkSync(base, join(repo, "updir"))
  symlinkSync(join(repo, ".env"), join(repo, "env.md"))
  symlinkSync(join(repo, ".config/notes.md"), join(repo, "hid.md"))
  linkSync(join(base, "secret.md"), join(repo, "hard.md"))
  execFileSync("mkfifo", [join(repo, "pipe.md")])
  mkdirSync(join(repo, "folder.md"))
  for (const path of [
    "../secret.md",
    "docs/../../secret.md",
    join(base, "secret.md"),
    ".env",
    ".git/config",
    ".config/notes.md",
    "notes/credentials.md",
    "ignored.md",
    "key.md",
    "token.txt.md",
    "big.md",
    "tool.exe",
    "fake.png",
    "binary.txt",
    "out.md",
    "updir/secret.md",
    "env.md",
    "hid.md",
    "hard.md",
    "pipe.md",
    "folder.md",
    "missing.md",
  ]) {
    await expect(attach(path), path).rejects.toThrow(/Not attached/)
  }
  expect(hub.view("maps").files).toEqual([])
})

test("a folder that is no repo, or is the home folder, gives no root", () => {
  expect(repoRoot(base)).toBeNull()
  expect(repoRoot(join(repo, "docs"))).toBe(repo)
  expect(repoRoot(repo, repo)).toBeNull()
})

test("needs an owning session to know the repo", async () => {
  hub.create({ id: "nobody", title: "Nobody", owner: null })
  await expect(hub.attachFile("nobody", { path: PLAN })).rejects.toThrow(/no owning session/)
})

test("an edit shows by itself and is compared with what was read", async () => {
  await attach(PLAN)
  const id = only().id
  hub.markFileRead("maps", id, only().version)
  expect(only().unread).toBeNull()
  put(PLAN, "# Offline packs\n\nOne file per walk.\n")
  const detail = hub.file("maps", id)
  expect(detail.file.unread).toBe("updated")
  expect(JSON.stringify(detail.block?.tree)).toContain("per walk")
  expect(JSON.stringify(detail.before?.tree)).toContain("per region")
})

test("a deleted, too large or newly unsafe file keeps its last copy and says so", async () => {
  await attach(PLAN)
  const id = only().id
  const states: string[] = []
  const look = () => {
    const { file, block } = hub.file("maps", id)
    states.push(file.state)
    expect(JSON.stringify(block?.tree)).toContain("per region")
  }
  put(PLAN, "a".repeat(1024 * 1024 + 1))
  look()
  unlinkSync(join(repo, PLAN))
  look()
  put("secret.md", "# outside\n", base)
  symlinkSync(join(base, "secret.md"), join(repo, PLAN))
  look()
  rmSync(repo, { recursive: true })
  look()
  expect(states).toEqual(["too-large", "deleted", "refused", "deleted"])
})

test("finishing keeps the last copy, and later edits no longer reach it", async () => {
  await attach(PLAN)
  put(PLAN, "# Last words\n")
  hub.finish("maps")
  put(PLAN, "# After the end\n")
  expect(hub.file("maps", only().id).file.title).toBe("Last words")
})

test("a comment on a file reaches the agent with the path and lines", async () => {
  await attach(PLAN)
  const id = only().id
  const batch = submitSeen(hub, "maps", [
    {
      kind: "comment",
      block: id,
      anchor: "part:item:1:Order",
      quote: "Build the packs",
      text: "Nightly?",
    },
  ])
  expect(batch.prompt).toContain(`Comment on file "${PLAN}" lines 7`)
  await hub.flushHeld()
  const [response] = hub.responses({ thread: "maps" }).responses.map(agentResponse)
  expect(response).toMatchObject({ file: PLAN, lines: "7", text: "Nightly?" })
  expect(response).not.toHaveProperty("block")

  const comment = () => hub.file("maps", id).block?.comments[0]
  expect(comment()?.status).toBe("current")
  hub.replyToComment("maps", response?.id as string, "Yes")
  put(PLAN, "# Offline packs\n\nNothing about building.\n")
  expect(comment()).toMatchObject({ status: "outdated", replies: [{ text: "Yes" }] })
  hub.resolveComments("maps", undefined, PLAN)
  expect(comment()?.status).toBe("resolved")
})

test("a file that is read only takes no comment", async () => {
  put("a.ts", "export const a = 1\n")
  await attach("a.ts")
  expect(() =>
    submitSeen(hub, "maps", [{ kind: "comment", block: only().id, text: "why" }]),
  ).toThrow(/read only/)
})

test("removing takes it off the list, and a path written but not attached is pointed out", async () => {
  expect(await hub.unattached("maps", [`See \`${PLAN}\` and docs/nothing.md.`])).toEqual([
    `${PLAN} is not attached, so it does not open: attach_file adds it.`,
  ])
  await attach(PLAN)
  expect(await hub.unattached("maps", [PLAN])).toEqual([])
  await hub.attachFile("maps", { path: PLAN, remove: true })
  expect(hub.view("maps").files).toEqual([])
})

const git = (cwd: string, ...args: string[]) => {
  const who = ["-c", "user.name=t", "-c", "user.email=t@example.com"]
  execFileSync("git", ["-C", cwd, ...who, ...args], { stdio: "pipe" })
}

const worktree = () => {
  git(repo, "add", "-A")
  git(repo, "commit", "-qm", "start")
  const tree = join(base, "wt")
  git(repo, "worktree", "add", "-q", tree, "-b", "wt")
  return tree
}

test("a file in a registered worktree attaches under its path inside it", async () => {
  const tree = worktree()
  put("docs/new.md", "# From the branch\n", tree)
  await attach(join(tree, "docs/new.md"))
  expect(only()).toMatchObject({ path: "docs/new.md", title: "From the branch", fromMain: false })
  expect(JSON.stringify(hub.view("maps"))).not.toContain(base)
  await hub.attachFile("maps", { path: join(tree, "docs/new.md"), remove: true })
  expect(hub.view("maps").files).toEqual([])
})

test("a removed worktree falls back to the main checkout, else keeps the last copy", async () => {
  const tree = worktree()
  put(PLAN, "# From the branch\n", tree)
  put("docs/only.md", "# Only there\n", tree)
  await attach(join(tree, PLAN))
  await attach(join(tree, "docs/only.md"))
  const [plan, lone] = hub.view("maps").files ?? []
  git(repo, "worktree", "remove", "--force", tree)
  expect(hub.file("maps", plan?.id as string).file).toMatchObject({
    state: "ok",
    fromMain: true,
    title: "Offline packs",
  })
  const kept = hub.file("maps", lone?.id as string)
  expect(kept.file).toMatchObject({ state: "deleted", fromMain: false })
  expect(JSON.stringify(kept.block?.tree)).toContain("Only there")
})

test("refuses a folder that only claims to be a worktree, and repositories inside one", async () => {
  const tree = worktree()
  // Another repository; one with a copy of a real worktree's pointer; one nested inside.
  const other = join(base, "other")
  git(base, "init", "-q", other)
  put("a.md", "# other\n", other)
  const posing = join(base, "posing")
  put(".git", `gitdir: ${join(repo, ".git/worktrees/wt")}\n`, posing)
  put("a.md", "# posing\n", posing)
  git(base, "init", "-q", join(tree, "inner"))
  put("inner/a.md", "# inner\n", tree)
  // Every other rule holds in a worktree too.
  put(".env", "A=1\n", tree)
  symlinkSync(join(other, "a.md"), join(tree, "out.md"))
  for (const path of [
    join(other, "a.md"),
    join(posing, "a.md"),
    join(tree, "inner/a.md"),
    join(tree, ".env"),
    join(tree, "out.md"),
    `${tree}/../other/a.md`,
  ]) {
    await expect(attach(path), path).rejects.toThrow(/Not attached/)
  }
})

test("another repository where a removed worktree stood is not read", async () => {
  const tree = worktree()
  put("docs/only.md", "# Only there\n", tree)
  await attach(join(tree, "docs/only.md"))
  rmSync(tree, { recursive: true })
  git(base, "init", "-q", tree)
  put("docs/only.md", "# Planted\n", tree)
  const { file, block } = hub.file("maps", only().id)
  expect(file.state).toBe("deleted")
  expect(JSON.stringify(block?.tree)).not.toContain("Planted")
})

test("a main checkout path taken over by another repository is not read", async () => {
  await attach(PLAN)
  const id = only().id
  const moved = join(base, "moved")
  const read = () => {
    const { file, block } = hub.file("maps", id)
    expect(JSON.stringify(block?.tree)).not.toContain("Planted")
    return file.state
  }
  // As a worktree of another repository, then as a repository of its own.
  const other = join(base, "other")
  git(base, "init", "-q", other)
  git(other, "commit", "-qm", "start", "--allow-empty")
  renameSync(repo, moved)
  git(other, "worktree", "add", "-q", repo, "-b", "there")
  put(PLAN, "# Planted\n")
  expect(read()).toBe("deleted")
  rmSync(repo, { recursive: true })
  git(base, "init", "-q", repo)
  put(PLAN, "# Planted\n")
  expect(read()).toBe("deleted")
})
