import { describe, expect, test } from "bun:test"
import { cleanName, defaultName, NAME_MAX, serverLabels } from "@threadwrangler/core"

const OFFICIAL = "https://official.example.com"
const server = (origin: string, name = "", hosted = false) => ({ origin, name, hosted })

describe("a server's name before the user gives one", () => {
  test.each([
    ["https://studio.example.net", "Studio"],
    ["https://garden-shed.example.net", "Garden shed"],
    ["https://threads.studio.example.net", "Studio"],
    ["https://www.app.field.example.net", "Field"],
    ["https://threads.local", "Threads"],
    ["https://studio.example.net:8443", "Studio"],
    ["http://localhost:8787", "Localhost"],
    ["https://192.0.2.10:8787", "192.0.2.10:8787"],
    ["https://[2001:db8::1]", "[2001:db8::1]"],
  ])("%s reads %s", (origin, name) => {
    expect(defaultName(origin)).toBe(name)
  })

  test("a second of the same name is numbered, also beside a name the user chose", () => {
    const list = [
      server("https://studio.example.com"),
      server("https://studio.example.net"),
      server("https://studio.example.org", "Studio 2"),
    ]
    expect([...serverLabels(list, null).values()].map((l) => l.name)).toEqual([
      "Studio",
      "Studio 3",
      "Studio 2",
    ])
  })
})

describe("a server's label", () => {
  test("the official server is its sign alone until it is named", () => {
    const label = (name: string) =>
      serverLabels([server(OFFICIAL, name, true)], OFFICIAL).get(OFFICIAL)
    expect(label("")).toEqual({ name: "Official server", sign: "official", bare: true })
    expect(label("Work")).toEqual({ name: "Work", sign: "official", bare: false })
  })

  test("your own says whether it is a computer or a cloud, and always shows its name", () => {
    const list = [
      server("https://a.example.net"),
      server("https://b.example.net", "Field notes", true),
    ]
    expect([...serverLabels(list, OFFICIAL).values()]).toEqual([
      { name: "A", sign: "own", bare: false },
      { name: "Field notes", sign: "cloud", bare: false },
    ])
  })

  test("a typed name is one line of at most 24 characters", () => {
    expect(cleanName("  Garden \n shed ")).toBe("Garden shed")
    expect(cleanName("x".repeat(40))).toHaveLength(NAME_MAX)
  })
})
